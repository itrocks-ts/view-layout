import { getActions }           from '@itrocks/action'
import type { Request }         from '@itrocks/action-request'
import { appDir }               from '@itrocks/app-dir'
import { fileOf }               from '@itrocks/class-file'
import { baseType }             from '@itrocks/class-type'
import type { Type }            from '@itrocks/class-type'
import { Edit as Form }         from '@itrocks/edit'
import { Output as View }       from '@itrocks/output'
import { renderSummary }        from '@itrocks/output'
import { groupOf }              from '@itrocks/property-group'
import { hiddenOf }             from '@itrocks/property-view'
import { visibilityOf }         from '@itrocks/property-view'
import { ReflectClass }         from '@itrocks/reflect'
import type { ReflectProperty } from '@itrocks/reflect'
import { EDIT }                 from '@itrocks/transformer'
import { HTML }                 from '@itrocks/transformer'
import { OUTPUT }               from '@itrocks/transformer'
import { dirname }              from 'node:path'
import { relative }             from 'node:path'
import { resolve }              from 'node:path'
import type { LayoutColumns }   from './layout'
import { layoutDeclarationOf }  from './layout'
import type { LayoutSection }   from './layout'
import type { ViewLayout }      from './layout'

export { Layout }             from './layout'
export type { LayoutColumns } from './layout'
export { layoutOf }           from './layout'
export type { LayoutSection } from './layout'
export type { ViewLayout }    from './layout'

type Entry<T extends object> = PropertyList<T> | { object: T, style?: string, template: string }

type Field<T extends object> = Item & {
	hidden:   boolean
	property: ReflectProperty<T>
}

type Item = { group?: string, name: string }

type Placements = {
	counts: string
	grids:  Map<string, Set<string>>
	rules:  Map<string, string>
}

type PropertyList<T extends object> = {
	group?:     string
	properties: { property: ReflectProperty<T>, style?: string }[]
	style?:     string
}

const layouts   = new WeakMap<Function, object>()
const noColumns = {}
const styles    = new WeakMap<LayoutColumns, Placements>()

function configuredLayout<T extends object>(type: new () => ViewLayout<T>)
{
	const cached = layouts.get(type) as ViewLayout<T> | undefined
	if (cached) return cached

	const layout = new type()
	layouts.set(type, layout)
	return layout
}

function dividers(items: Item[], grids: Placements['grids'])
{
	const counts = new Array<string>()
	for (const [count, names] of grids) {
		const placed = ({ group, name }: Item) => names.has(name) || (!!group && names.has(group))
		if (items.some(placed) && !items.every(placed)) {
			counts.push(count)
		}
	}
	return counts.join(' ')
}

function grid<T extends object>(
	section: LayoutSection, fields: Set<Field<T>>, object: T, owner: Type<T>, includeUnplaced: boolean
)
{
	const direct =
		typeof section === 'string' ? [section] :
		Array.isArray(section)      ? section   :
		undefined
	const byGroup = new Map<string | undefined, PropertyList<T>>()
	const columns = placements(direct ? noColumns : section as LayoutColumns)
	const entries = new Array<Entry<T>>()
	const items   = new Array<Item>()

	function addField(field: Field<T>)
	{
		fields.delete(field)
		if (!field.hidden) {
			items.push(field)
		}

		const { group, name, property } = field
		const style      = columns.rules.get(name)
		const subFields  = ('subFields' in property) && (property.subFields === true)
		const standalone = !group || (subFields && style)
		let   list       = standalone
			? undefined
			: byGroup.get(group)
		if (!list) {
			const groupStyle = group && columns.rules.get(group)
			list = {
				group,
				properties: [],
				style: (subFields && style)
					? ((groupStyle ?? '') + style)
					: groupStyle
			}
			entries.push(list)
			if (!standalone) {
				byGroup.set(group, list)
			}
		}
		list.properties.push({ property, style })
	}

	// Column layouts keep display order when the view collapses to a single column.
	if (!direct) {
		for (const field of fields) {
			if (includeUnplaced || columns.rules.has(field.name) || (field.group && columns.rules.has(field.group))) {
				addField(field)
			}
		}
	}
	for (const name of direct ?? columns.rules.keys()) {
		if (name.startsWith('./') || name.startsWith('../') || name.startsWith('/')) {
			entries.push({ object, style: columns.rules.get(name), template: templatePath(owner, name) })
			items.push({ name })
			continue
		}
		if (!direct) continue
		// Each explicit item keeps its position even if another belongs to the same group.
		byGroup.clear()
		for (const field of fields) {
			if ((field.name === name) || (field.group === name)) {
				addField(field)
			}
		}
	}

	return { columns: columns.counts, dividers: dividers(items, columns.grids), entries }
}

function placements(columns: LayoutColumns)
{
	const cached = styles.get(columns)
	if (cached) return cached

	const grids = new Map<string, Set<string>>()
	const rules = new Map<string, string>()
	for (const [count, grid] of Object.entries(columns)) {
		if (grid.length !== Number(count)) {
			throw new Error(`Expected ${count} layout columns, got ${grid.length}`)
		}
		const names = new Set<string>()
		grids.set(count, names)
		let order = 0
		for (const [index, column] of grid.entries()) {
			for (const name of column) {
				names.add(name)
				const style = rules.get(name) ?? ''
				rules.set(name, `${style}--c${count}:${2 * index + 1} / span 2;--o${count}:${order ++};`)
			}
		}
	}
	const result = { counts: Object.keys(columns).join(' '), grids, rules }
	styles.set(columns, result)
	return result
}

async function render<T extends object>(
	action: Form<T> | View<T>, request: Request<T>, view: 'edit' | 'output', options?: ViewLayout<T>
) {
	const declaration = layoutDeclarationOf<T>(request.type, HTML, view)
	const layout      = options ?? (declaration && configuredLayout(declaration.type))
	if (!layout) return
	const object = await action.getObject(request)
	const owner  = options
		? request.type
		: (declaration?.owner ?? request.type)

	// property-view adds visibleProperties to the composed reflection class at bootstrap.
	const reflect = new ReflectClass<T>(object) as ReflectClass<T> & {
		visibleProperties(action: string): Promise<ReflectProperty<T>[]>
	}
	const visible = await reflect.visibleProperties(view)
	const groups  = layout.groups && new Map<keyof T, string>()
	if (groups && layout.groups) {
		for (const [group, names] of Object.entries(layout.groups)) {
			for (const name of names) {
				groups.set(name, group)
			}
		}
	}

	const fields = new Set<Field<T>>()
	for (const property of selected(visible, layout.properties)) {
		const group = groups
			? groups.get(property.name)
			: groupOf<T>(object, property.name)
		// Hidden inputs must still be submitted, but they occupy no space in the grid.
		const hidden = !!hiddenOf<T>(object, property.name).length
			&& (await visibilityOf<T>(object, property.name, HTML, view, () => property.value) === 'hidden')
		fields.add({ group, hidden, name: String(property.name), property })
	}

	const sections = []
	for (const section of layout.sections ?? [layout.columns]) {
		const content = grid(section, fields, object, owner, !layout.sections)
		if (content.entries.length) {
			sections.push(content)
		}
	}

	const summary        = layout.summary ?? action.summary
	const summaryContent = summary
		? await renderSummary(summary, object, layout.summary ? owner : object)
		: undefined

	action.actions = getActions(object, request.action)
	Object.assign(action, { className: baseType(request.type).name, sections, summaryContent })

	return action.htmlTemplateResponse(object, request, __dirname + '/' + view + '.html')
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

function templatePath(owner: Type, name: string)
{
	if (name.startsWith('/')) return name
	const file = fileOf(owner)
	if (!file) {
		throw new Error(`Cannot resolve ${name} without the file declaring @Layout on ${owner.name}`)
	}
	return '/' + relative(appDir, resolve(dirname(file), name)).replaceAll('\\', '/')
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
