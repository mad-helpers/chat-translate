// Static Glisse surfaces for the two isolated Shadow DOMs. The installer only needs chat.js.
import { readFileSync, writeFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { Button, Glass } from 'glisse'

const css = readFileSync(new URL(import.meta.resolve('glisse/styles.css')), 'utf8')
const license = readFileSync(new URL('../LICENSE', import.meta.resolve('glisse/styles.css')), 'utf8').trim()
const rules = ['.lg-glass', '.lg-glass[data-variant="regular"]', '.lg-button', '.lg-button[data-icon="only"]', '.lg-button > svg']
const skin = rules.map(selector => {
  const start = css.indexOf('\n' + selector + ' {')
  if (start < 0) throw new Error('Missing Glisse rule ' + selector)
  return css.slice(start + 1, css.indexOf('}', start) + 1).replace(/\/\*[^]*?\*\//g, '').replace(/\s+/g, ' ')
}).join('\n    ')
const launcher = render(h(Button, { id:'collapse', 'aria-controls':'actions', 'aria-expanded':false, icon:h('svg') }))
const surface = render(h(Glass, { variant:'regular', id:'actions' }, 'ACTIONS'))
const source = readFileSync('chat.js', 'utf8')
const markers = /  \/\/ BEGIN GLISSE[^]*?  \/\/ END GLISSE/
if (!markers.test(source)) throw new Error('Missing Glisse markers')
const block = [
  '  // BEGIN GLISSE · npm run build:glass',
  '  /* ' + license + ' */',
  '  const glassCSS = `\n    ' + skin + '\n  `',
  '  const launcher = `' + launcher.replace('<svg></svg>', '${ICONS.brand}') + '`',
  '  const glassMenu = actions => `' + surface.replace('ACTIONS', '${actions}') + '`',
  '  // END GLISSE',
].join('\n')
writeFileSync('chat.js', source.replace(markers, () => block))

