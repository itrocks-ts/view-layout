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
The layout lists columns from left to right. Each column is an array of group or property names in
top-to-bottom order.

```ts
import { Group }              from '@itrocks/property-group'
import { EDIT, HTML, OUTPUT } from '@itrocks/transformer'
import { Layout }             from '@itrocks/view-layout'

@Group('essentials', 'number', 'subject', 'priority', 'status')
@Group('qualification', 'assigned', 'tags')
@Group('planning', 'remaining', 'planned', 'dueDate')
@Group('hierarchy', 'role', 'parent', 'relations')
@Layout(HTML, [EDIT, OUTPUT], {
	2: [['essentials', 'qualification'], ['planning', 'hierarchy']],
	3: [['essentials'], ['planning', 'tags'], ['hierarchy', 'assigned']]
})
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

A property marked `@FullWidth()` spans every column in its section and places its label above the
value. Use `@Label('Working time')` for a translated caption, or `@Label(false)` or `@Label('')` to
hide it without moving the other fields. Both decorators come
from [`@itrocks/property-view`](https://github.com/itrocks-ts/property-view) and apply in new, edit
and output views.

### Sections and templates

Pass an array to list the sections to show from top to bottom. A section can be a single name, an ordered
array of names or a column layout. Each section chooses its own number of columns. A name can refer to a field,
a group or an HTML template in either a full-width section or a column.

To show a summary on the right of the action bar, pass an object with `summary` and either `columns` or `sections`.
In `app/ticket.ts`, this layout shows the tracking information beside the buttons and a full-width description
between two independent grids.

```ts
import { Group }              from '@itrocks/property-group'
import { EDIT, HTML, OUTPUT } from '@itrocks/transformer'
import { Layout }             from '@itrocks/view-layout'

@Group('identity', 'number', 'subject')
@Layout(HTML, [EDIT, OUTPUT], {
	sections: [
		{
			2: [['identity'], ['status']],
			3: [['number'], ['subject'], ['status']]
		},
		['description'],
		{ 2: [['priority'], ['assigned']] }
	],
	summary: '{./tracking.html}'
})
class Ticket
{

	assigned    = ''
	author      = ''
	description = ''
	number      = ''
	priority    = ''
	status      = ''
	subject     = ''

}
```

The template engine evaluates `summary` against the current object. Use plain text, an expression such as
`'{number}'`, a combination such as `'Ticket {number}'` or an include such as `'{./tracking.html}'`.
Only use trusted template source. An empty result leaves the action bar unchanged.

The included `app/tracking.html` receives the ticket as its context. It can use the usual
[template expressions](https://github.com/itrocks-ts/template) and
[reflected properties](https://github.com/itrocks-ts/template-insight).

```html
<!--id?-->
<p>Created by {%property.author.output}</p>
<!--end-->
```

- Paths starting with `./` or `../` resolve from the class file declaring `@Layout`, including for inherited
  layouts. The framework uses [`@itrocks/class-file`](https://github.com/itrocks-ts/class-file).
  A leading `/` uses the template engine's application paths. Nested includes and assets are relative to the template.
- The array selects the fields to render. The first matching section takes a field. In the example, `author`
  appears only through the template. An empty array displays no fields.
- A column section includes the fields and templates named across all its column counts. For example,
  `{ 2: [['identity'], ['./tracking.html', 'status']] }` places the summary above the status in the second column.
  When the grid collapses to one column, templates follow the fields in order of first appearance.

## Layout API

- `Layout(format, view, layout)` accepts one view or an array of views. Pass a `LayoutColumns` object for a single
  grid, an array of `LayoutSection` entries for successive sections, an options object with any subset of
  `ViewLayout<T>` or a class implementing `ViewLayout<T>`. Subclasses inherit layouts and can override individual
  format and view pairs.
- `layoutOf(target, format, view)` returns the registered class or `undefined`. The target can be a class or instance.
  For inline definitions, the decorator creates one class shared by the declared views.
- `LayoutColumns` maps each supported column count from 2 to 6 to that many arrays. A field declaration overrides
  its group's placement. Each entry is one exact name, including any spaces. The browser selects the widest
  declared layout that fits, using `20rem` per column of available view width. A missing count falls back to
  the next smaller layout. Fields without a placement for the active count span the grid below the columns.
- `ViewLayout<T>.columns` describes a single grid with all selected visible fields. Optional `sections` take
  precedence over `columns`. Each `LayoutSection` accepts a string, an array of strings or a `LayoutColumns` object.
- `properties` optionally selects an ordered list of visible fields. `groups` optionally replaces the business
  groups with a record of group names and property lists. In column layouts, the first field of a group
  determines the group's position.
- `summary` optionally sets the [action bar summary](#sections-and-templates) for edit, creation and output.
  It takes precedence over the action's `summary`. A layout with only `summary` keeps all visible fields.
- `new Edit<T>(layout)` and `new Output<T>(layout)` accept a `ViewLayout<T>` directly for a specific action.
  The supplied layout takes precedence over the decorator and resolves relative paths from the requested class.
  The actions inherit the standard JSON responses.

The server creates a registered layout once and caches the column rules by object identity. Treat layout
definitions as immutable. For a request-specific layout, pass a fresh definition to the action.

The server renders each property once. CSS Grid and container queries handle resizing without browser scripts.
The framework loads the stylesheet when the first layout is displayed and reuses it on subsequent views.
