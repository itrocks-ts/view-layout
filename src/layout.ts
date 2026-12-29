import type { ObjectOrType } from '@itrocks/class-type'
import type { Type }         from '@itrocks/class-type'
import { decorate }          from '@itrocks/decorator/class'
import { decoratorOf }       from '@itrocks/decorator/class'
import type { Direction }    from '@itrocks/transformer'
import type { Format }       from '@itrocks/transformer'

export type ViewLayout<T extends object = Record<string, unknown>> = {
	columns:     Partial<Record<2 | 3 | 4 | 5 | 6, readonly (readonly string[])[]>>
	groups?:     Record<string, readonly (keyof T)[]>
	properties?: readonly (keyof T)[]
}

type LayoutClass<T extends object> = new () => ViewLayout<T>
type Layouts<T extends object>     = Map<Format, Map<Direction, LayoutClass<T>>>

const LAYOUT = Symbol('layout')

export function Layout<T extends object>(
	format: Format, views: Direction | readonly Direction[], layout: LayoutClass<T> | ViewLayout<T>['columns']
) {
	const type = typeof layout === 'function' ? layout : columnLayout(layout)

	return (target: Type<T>) => {
		const layouts = new Map(decoratorOf<Layouts<T>>(target, LAYOUT, new Map()))
		const entries = new Map(layouts.get(format))
		for (const view of typeof views === 'object' ? views : [views]) {
			entries.set(view, type)
		}
		layouts.set(format, entries)
		decorate(LAYOUT, layouts)(target)
	}
}

function columnLayout(columns: ViewLayout['columns'])
{
	return class
	{
		columns = columns
	}
}

export function layoutOf<T extends object>(target: ObjectOrType<T>, format: Format, view: Direction)
{
	return decoratorOf<Layouts<T> | undefined>(target, LAYOUT, undefined)?.get(format)?.get(view)
}
