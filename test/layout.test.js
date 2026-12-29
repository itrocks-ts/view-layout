const { File }                  = require('@itrocks/class-file')
const { Group }                 = require('@itrocks/property-group')
const { DisplayOrder }          = require('@itrocks/property-view')
const { initOrderedProperties } = require('@itrocks/property-view')
const { Invisible }             = require('@itrocks/property-view')
const { Template }              = require('@itrocks/template')
const { EDIT }                  = require('@itrocks/transformer')
const { HTML }                  = require('@itrocks/transformer')
const { OUTPUT }                = require('@itrocks/transformer')
const { Edit }                  = require('@itrocks/view-layout')
const { Layout }                = require('@itrocks/view-layout')
const { layoutOf }              = require('@itrocks/view-layout')
const { Output }                = require('@itrocks/view-layout')
const assert                    = require('node:assert/strict')
const { test }                  = require('node:test')

initOrderedProperties()

function model()
{
	class Ticket
	{

		author      = 'Ada'
		description = 'Details'
		number      = 42
		priority    = 'High'
		status      = 'Open'
		subject     = 'Check columns'

	}

	DisplayOrder('number', 'subject', 'priority', 'status', 'description', 'author')(Ticket)
	Group('identity', 'number', 'subject')(Ticket)
	Invisible(HTML, EDIT)(Ticket.prototype, 'author')
	return Ticket
}

async function render(type, view = OUTPUT, layout, summary)
{
	const action = (view === EDIT)
		? new Edit(layout)
		: new Output(layout)
	const object = new type()
	action.summary = summary
	action.htmlTemplateResponse = function(data, request, file)
	{
		// Supply the view helpers normally composed by the application.
		for (const section of this.sections ?? []) {
			for (const entry of section.entries) {
				for (const { property } of entry.properties ?? []) {
					property.singleField              = true
					property.edit                     = property.value
					property.outputMandatoryContainer = property.value
				}
			}
		}

		const template = new Template(data, { ...this, action: request.action })
		template.parsers = [['@', () => 'ticket'], ['%', () => false]]
		return template.parseFile(file)
	}
	return action.html({ action: view, getObject: () => object, type })
}

function renderedProperties(html)
{
	return Array.from(html.matchAll(/data-property="([^"]+)"/g), match => match[1])
}

test('a columns object keeps all visible fields in display order and a full-width remainder', async () => {
	const Ticket  = model()
	const columns = { 2: [['status'], ['identity']] }
	Layout(HTML, [EDIT, OUTPUT], columns)(Ticket)

	const Definition = layoutOf(Ticket, HTML, EDIT)
	assert.equal(Definition, layoutOf(new Ticket(), HTML, OUTPUT))
	assert.equal(new Definition().columns, columns)
	const html = await render(Ticket)
	assert.deepEqual(renderedProperties(html), ['number', 'subject', 'priority', 'status', 'description', 'author'])
	assert.match(html, /data-columns="2" data-dividers="2"/)
	assert.match(html, /data-group="identity" style="--c2:3 \/ span 2;/)
})

test('a layout class and action-specific property selection retain their precedence', async () => {
	const Ticket = model()
	class Selection
	{

		columns    = { 2: [['main'], ['author']] }
		groups     = { main: ['subject'] }
		properties = ['subject', 'author']

	}
	Layout(HTML, OUTPUT, Selection)(Ticket)
	assert.equal(layoutOf(Ticket, HTML, OUTPUT), Selection)
	const html = await render(Ticket)
	assert.deepEqual(renderedProperties(html), ['subject', 'author'])
	assert.match(html, /data-group="main" style="--c2:1 \/ span 2;/)
	const custom = await render(Ticket, OUTPUT, { columns: {}, properties: ['status'] })
	assert.deepEqual(renderedProperties(custom), ['status'])
})

test('a layout only renders a non-empty summary and can disable the action summary', async t => {
	const renderSummary = t.mock.method(require('@itrocks/output'), 'renderSummary')
	const Ticket        = model()
	File(__filename)(Ticket)

	for (const view of [EDIT, OUTPUT]) {
		renderSummary.mock.resetCalls()
		const layout = { columns: {} }
		await render(Ticket, view, layout)
		const disabled = await render(Ticket, view, { ...layout, summary: '' }, '{subject}')
		assert.doesNotMatch(disabled, /class="summary"/)
		assert.equal(renderSummary.mock.callCount(), 0)

		const fallback = await render(Ticket, view, layout, '{subject}')
		assert.match(fallback, /<div class="summary">Check columns<\/div>/)
		assert.equal(renderSummary.mock.callCount(), 1)
	}
})

test('a summary template receives the object and resolves from the declaring class in both headers', async () => {
	const Ticket = model()
	Layout(HTML, [EDIT, OUTPUT], { sections: ['subject'], summary: '{./summary.html}' })(Ticket)
	File(__filename)(Ticket)

	class Child extends Ticket {}
	File(__dirname + '/child/child.js')(Child)
	for (const view of [EDIT, OUTPUT]) {
		const html = await render(Child, view)
		assert.match(html, /<\/ul>\s*<div class="summary">\s*<strong>Check columns<\/strong>\s*<\/div>\s*<\/header>/)
		assert.match(html, /href="[^"]*\/test\/summary.css"/)
		assert.equal(html.match(/<strong>/g).length, 1)
		assert.deepEqual(renderedProperties(html), ['subject'])
	}
})

test('direct sections order groups, fields and object templates, respecting visibility in both views', async () => {
	const Ticket = model()
	Layout(HTML, [EDIT, OUTPUT], [['status', './summary.html', 'identity'], 'author'])(Ticket)
	// CommonJS discovers the class file after its decorators have run.
	File(__filename)(Ticket)

	class Child extends Ticket {}
	File(__dirname + '/child/child.js')(Child)
	for (const view of [EDIT, OUTPUT]) {
		const html = await render(Child, view)
		const expected = ['status', 'number', 'subject']
		if (view === OUTPUT) {
			expected.push('author')
		}
		assert.deepEqual(renderedProperties(html), expected)
		assert.match(html, /data-property="status".*<strong>Check columns<\/strong>.*data-property="number"/s)
		assert.match(html, /href="[^"]*\/test\/summary.css"/)
		assert.equal(html.match(/class="layout-grid"/g).length, (view === EDIT) ? 1 : 2)
	}
})

test('each column section has its own responsive placements and includes a template once', async () => {
	const Ticket = model()
	File(__filename)(Ticket)
	Layout(HTML, [EDIT, OUTPUT], [
		{
			2: [['identity'], ['./summary.html']],
			3: [['number'], ['./summary.html'], ['subject']]
		},
		'description',
		{ 2: [['status'], ['priority']] }
	])(Ticket)

	for (const view of [EDIT, OUTPUT]) {
		const html = await render(Ticket, view)
		assert.deepEqual(renderedProperties(html), ['number', 'subject', 'description', 'priority', 'status'])
		assert.equal(html.match(/<strong>Check columns<\/strong>/g).length, 1)
		assert.match(html, /class="layout-template" style="--c2:3 \/ span 2;--o2:1;--c3:3 \/ span 2;--o3:1;"/)
		assert.match(html, /data-columns="2 3".*data-property="description".*data-columns="2"/s)
		assert.match(html, /data-property="status" style="--c2:1 \/ span 2;--o2:0;"/)
		assert.doesNotMatch(html, /data-dividers=/)
	}
})

test('fields belonging to a group keep their declared position around a template', async () => {
	const Ticket = model()
	File(__filename)(Ticket)
	Layout(HTML, OUTPUT, [['subject', './summary.html', 'number'], 'identity'])(Ticket)
	const html = await render(Ticket)
	assert.deepEqual(renderedProperties(html), ['subject', 'number'])
	assert.match(html, /data-property="subject".*<strong>Check columns<\/strong>.*data-property="number"/s)
})

test('invalid grids and missing class files report the declaration error', async () => {
	const Ticket = model()
	Layout(HTML, EDIT, [{ 2: [['identity']] }])(Ticket)
	Layout(HTML, OUTPUT, ['./summary.html'])(Ticket)
	await assert.rejects(render(Ticket, EDIT), /Expected 2 layout columns, got 1/)
	await assert.rejects(render(Ticket), /Cannot resolve .\/summary.html.*Ticket/)
})

test('standard and layout views evaluate summary expressions on the current object', async () => {
	const Ticket = model()
	File(__filename)(Ticket)
	for (const view of [EDIT, OUTPUT]) {
		assert.doesNotMatch(await render(Ticket, view), /class="summary"/)
		const standard = await render(Ticket, view, undefined, '{subject}')
		assert.match(standard, /<div class="summary">Check columns<\/div>/)
		const numeric = await render(Ticket, view, undefined, '{number}')
		assert.match(numeric, /<div class="summary">42<\/div>/)
		assert.doesNotMatch(await render(Ticket, view, undefined, '{missing}'), /class="summary"/)
		const template = await render(Ticket, view, undefined, '{./summary.html}')
		assert.match(template, /<div class="summary">\s*<strong>Check columns<\/strong>/)
		assert.match(template, /href="[^"]*\/test\/summary.css"/)

		Layout(HTML, view, { summary: 'Ticket {number} by {author}' })(Ticket)
		const html = await render(Ticket, view)
		assert.match(html, /<div class="summary">Ticket 42 by Ada<\/div>/)
		assert.ok(renderedProperties(html).includes('subject'))

		const columns = { 2: [['subject'], ['status']] }
		Layout(HTML, view, { columns, summary: '{subject}' })(Ticket)
		const grid = await render(Ticket, view)
		assert.match(grid, /data-columns="2"/)
		assert.match(grid, /<div class="summary">Check columns<\/div>/)
		assert.doesNotMatch(await render(Ticket, view, { columns }), /class="summary"/)
	}
})
