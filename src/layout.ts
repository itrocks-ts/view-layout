import type { ObjectOrType } from '@itrocks/class-type'
import type { Type }         from '@itrocks/class-type'
import { decorate }          from '@itrocks/decorator/class'
import { decoratorOf }       from '@itrocks/decorator/class'
import type { Direction }    from '@itrocks/transformer'
import type { Format }       from '@itrocks/transformer'

type InlineLayout<T extends object>      = LayoutColumns | readonly LayoutSection[] | Partial<ViewLayout<T>>
type LayoutClass<T extends object>       = new () => ViewLayout<T>
export type LayoutColumns                = Partial<Record<2 | 3 | 4 | 5 | 6, readonly (readonly string[])[]>>
type LayoutDeclaration<T extends object> = { owner: Type<T>, type: LayoutClass<T> }
type Layouts<T extends object>           = Map<Format, Map<Direction, LayoutDeclaration<T>>>
export type LayoutSection                = string | readonly string[] | LayoutColumns

export type ViewLayout<T extends object = Record<string, unknown>> = {
	columns:     LayoutColumns
	groups?:     Record<string, readonly (keyof T)[]>
	properties?: readonly (keyof T)[]
	sections?:   readonly LayoutSection[]
	summary?:    string
}

const LAYOUT = Symbol('layout')

function inlineLayout<T extends object>(layout: InlineLayout<T>): LayoutClass<T>
{
	let definition: Partial<ViewLayout<T>>
	if (Array.isArray(layout)) {
		definition = { sections: layout }
	}
	else if (
		('columns' in layout) || ('groups' in layout) || ('properties' in layout)
		|| ('sections' in layout) || ('summary' in layout)
	) {
		definition = layout
	}
	else {
		definition = { columns: layout as LayoutColumns }
	}

	return class
	{
		columns = {}
		constructor() {
			Object.assign(this, definition)
		}
	}
}

export function Layout<T extends object>(
	format: Format, views: Direction | readonly Direction[], layout: InlineLayout<T> | LayoutClass<T>
) {
	const type = (typeof layout === 'function')
		? layout
		: inlineLayout(layout)

	return (target: Type<T>) => {
		const layouts = new Map(decoratorOf<Layouts<T>>(target, LAYOUT, new Map()))
		const entries = new Map(layouts.get(format))
		for (const view of typeof views === 'object' ? views : [views]) {
			entries.set(view, { owner: target, type })
		}
		layouts.set(format, entries)
		decorate(LAYOUT, layouts)(target)
	}
}

export function layoutDeclarationOf<T extends object>(target: ObjectOrType<T>, format: Format, view: Direction)
{
	return decoratorOf<Layouts<T> | undefined>(target, LAYOUT, undefined)?.get(format)?.get(view)
}

export function layoutOf<T extends object>(target: ObjectOrType<T>, format: Format, view: Direction)
{
	return layoutDeclarationOf(target, format, view)?.type
}
