[![npm version](https://img.shields.io/npm/v/@itrocks/view-layout?logo=npm)](https://www.npmjs.org/package/@itrocks/view-layout)
[![npm downloads](https://img.shields.io/npm/dm/@itrocks/view-layout)](https://www.npmjs.org/package/@itrocks/view-layout)
[![GitHub](https://img.shields.io/github/last-commit/itrocks-ts/view-layout?color=2dba4e&label=commit&logo=github)](https://github.com/itrocks-ts/view-layout)
[![issues](https://img.shields.io/github/issues/itrocks-ts/view-layout)](https://github.com/itrocks-ts/view-layout/issues)
[![discord](https://img.shields.io/discord/1314141024020467782?color=7289da&label=discord&logo=discord&logoColor=white)](https://25.re/ditr)

# view-layout

Responsive layouts for grouped properties in object views and forms.

*This documentation was written by an artificial intelligence and may contain errors or approximations.
It has not yet been fully reviewed by a human. If anything seems unclear or incomplete,
please feel free to contact the author of this package.*

## Installation

Use Node.js 24 or later and enable `experimentalDecorators` in TypeScript.

```sh
npm i @itrocks/view-layout @itrocks/property-group @itrocks/transformer
```

## Usage in it.rocks

Declare business groups with [`@itrocks/property-group`](https://github.com/itrocks-ts/property-group).
The layout class lists columns from left to right. Each column is an array of group or property names in
top-to-bottom order.

```ts
import { Group }              from '@itrocks/property-group'
import { EDIT, HTML, OUTPUT } from '@itrocks/transformer'
import { Layout }             from '@itrocks/view-layout'
import type { ViewLayout }    from '@itrocks/view-layout'

class TicketLayout implements ViewLayout
{

	columns = {
		2: [['essentials', 'qualification'], ['planning', 'hierarchy']],
		3: [['essentials'], ['planning', 'tags'], ['hierarchy', 'assigned']]
	}

}

@Group('essentials', 'number', 'subject', 'priority', 'status')
@Group('qualification', 'assigned', 'tags')
@Group('planning', 'remaining', 'planned', 'dueDate')
@Group('hierarchy', 'role', 'parent', 'relations')
@Layout(HTML, [EDIT, OUTPUT], TicketLayout)
class Ticket
{

	number      = ''
	subject     = ''
	priority    = ''
	status      = ''
	assigned    = ''
	tags        = ''
	remaining   = 0
	planned     = 0
	dueDate?: Date
	role        = ''
	parent      = ''
	relations   = ''
	description = ''

}
```

With two columns, `qualification` follows `essentials` on the left. With three, `tags` follows `planning` in
the centre and `assigned` follows `hierarchy` on the right. The unplaced `description` spans the full width below the grid.

In a narrow view, fields follow the usual [display order](https://github.com/itrocks-ts/property-view)
in one column. The framework filters visible properties for the current action before grouping them.
The package supplies the templates and stylesheet. Its configuration composes the standard `Edit` and
`Output` actions. Creation uses the edit layout. Undecorated views use the standard templates.

## Layout API

- `Layout(format, view, layoutClass)` accepts one view or an array of views. For a separate form layout,
  use `@Layout(HTML, EDIT, TicketEditLayout)` alongside `@Layout(HTML, OUTPUT, TicketLayout)`.
  Subclasses inherit layouts and can override individual format and view pairs.
- `layoutOf(target, format, view)` returns the registered class or `undefined`. The target can be a class or instance.
- `ViewLayout<T>.columns` maps each supported column count from 2 to 6 to that many arrays.
  A field declaration overrides its group's placement. Omitted fields span the grid after the placed fields.
  A single horizontal rule separates these fields from the multi-column layout when both are present.
  Each entry is one exact name, including any spaces. The browser selects the widest declared layout that fits,
  using `20rem` per column of available view width. A missing count falls back to the next smaller layout.
- `properties` optionally selects an ordered list of visible fields. `groups` optionally replaces the business
  groups with a record of group names and property lists. The first field of a group determines its position.
- `new Edit<T>(layout)` and `new Output<T>(layout)` accept a `ViewLayout<T>` directly for a specific action.
  The supplied layout takes precedence over the decorator. The actions inherit the standard JSON responses.

The server creates a registered layout once and caches the column rules by object identity. Treat layout
definitions as immutable. For a request-specific layout, pass a fresh definition to the action.

The server renders each property once. CSS Grid and container queries handle resizing without browser scripts.
The framework loads the stylesheet when the first layout is displayed and reuses it on subsequent views.
