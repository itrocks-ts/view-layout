import type { Action }          from '@itrocks/action'
import { getActions }           from '@itrocks/action'
import type { Request }         from '@itrocks/action-request'
import { baseType }             from '@itrocks/class-type'
import { Edit as Form }         from '@itrocks/edit'
import { Output as View }       from '@itrocks/output'
import { groupOf }              from '@itrocks/property-group'
import { ReflectClass }         from '@itrocks/reflect'
import type { ReflectProperty } from '@itrocks/reflect'
import { EDIT }                 from '@itrocks/transformer'
import { HTML }                 from '@itrocks/transformer'
import { OUTPUT }               from '@itrocks/transformer'
import { layoutOf }             from './layout'
import type { ViewLayout }      from './layout'

export { Layout }          from './layout'
export { layoutOf }        from './layout'
export type { ViewLayout } from './layout'

type Section<T extends object> = {
	group?:     string
	properties: { property: ReflectProperty<T>, style?: string }[]
	style?:     string
}

const layouts = new WeakMap<Function, object>()
const styles  = new WeakMap<ViewLayout['columns'], { counts: string, rules: Map<string, string> }>()

function configuredLayout<T extends object>(type: new () => ViewLayout<T>)
{
	const cached = layouts.get(type) as ViewLayout<T> | undefined
	if (cached) return cached

	const layout = new type()
	layouts.set(type, layout)
	return layout
}

function placements(columns: ViewLayout['columns'])
{
	const cached = styles.get(columns)
	if (cached) return cached

	const rules = new Map<string, string>()
	for (const [count, grid] of Object.entries(columns)) {
		if (grid.length !== Number(count)) {
			throw new Error(`Expected ${count} layout columns, got ${grid.length}`)
		}
		let order = 0
		for (const [index, column] of grid.entries()) {
			for (const name of column) {
				const style = rules.get(name) ?? ''
				rules.set(name, `${style}--c${count}:${index + 1};--o${count}:${order ++};`)
			}
		}
	}
	const result = { counts: Object.keys(columns).join(' '), rules }
	styles.set(columns, result)
	return result
}

function selected<T extends object>(visible: ReflectProperty<T>[], names?: readonly (keyof T)[])
{
	if (!names) return visible

	const byName = new Map(visible.map(property => [property.name, property]))
	const result = new Array<ReflectProperty<T>>()
	for (const name of names) {
		const property = byName.get(name)
		if (!property) continue
		result.push(property)
		byName.delete(name)
	}
	return result
}

async function render<T extends object>(
	action: Action<T>, request: Request<T>, view: 'edit' | 'output', options?: ViewLayout<T>
) {
	const type   = layoutOf<T>(request.type, HTML, view)
	const layout = options ?? (type && configuredLayout(type))
	if (!layout) return
	const object = await action.getObject(request)

	// property-view adds visibleProperties to the composed reflection class at bootstrap.
	const reflect = new ReflectClass<T>(object) as ReflectClass<T> & {
		visibleProperties(action: string): Promise<ReflectProperty<T>[]>
	}
	const visible = await reflect.visibleProperties(view)
	const groups  = layout.groups && new Map<keyof T, string>()
	const columns = placements(layout.columns)
	if (groups && layout.groups) {
		for (const [group, names] of Object.entries(layout.groups)) {
			for (const name of names) {
				groups.set(name, group)
			}
		}
	}

	const sections = new Array<Section<T>>()
	const byGroup  = new Map<string, Section<T>>()
	for (const property of selected(visible, layout.properties)) {
		const group = groups
			? groups.get(property.name)
			: groupOf<T>(object, property.name)
		let section = group
			? byGroup.get(group)
			: undefined
		if (!section) {
			section = { group, properties: [], style: group ? columns.rules.get(group) : undefined }
			sections.push(section)
			if (group) {
				byGroup.set(group, section)
			}
		}
		section.properties.push({ property, style: columns.rules.get(String(property.name)) })
	}

	action.actions = getActions(object, request.action)
	Object.assign(action, { className: baseType(request.type).name, columns: columns.counts, sections })
	return action.htmlTemplateResponse(object, request, __dirname + '/' + view + '.html')
}

export class Edit<T extends object = object> extends Form<T>
{

	constructor(readonly layout?: ViewLayout<T>)
	{
		super()
	}

	async html(request: Request<T>)
	{
		return await render(this, request, EDIT, this.layout)
			?? super.html(request)
	}

}

export class Output<T extends object = object> extends View<T>
{

	constructor(readonly layout?: ViewLayout<T>)
	{
		super()
	}

	async html(request: Request<T>)
	{
		return await render(this, request, OUTPUT, this.layout)
			?? super.html(request)
	}

}
