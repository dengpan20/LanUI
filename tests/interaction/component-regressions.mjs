import assert from 'node:assert/strict'

async function settle(page) {
  // Cover ResizeObserver delivery, the scheduled write and the resulting layout.
  await page.evaluate(async () => {
    for (let frame = 0; frame < 3; frame++) await new Promise(resolve => requestAnimationFrame(resolve))
  })
}

async function assertFocused(locator, context = '') {
  const actual = await locator.evaluate(node => {
    const active = document.activeElement
    return node === active ? null : active?.id || active?.className || active?.tagName || 'no active element'
  })
  assert.equal(actual, null, context + 'Expected focus on ' + locator + ', found ' + actual)
}

async function openMenu(page, searchable, id = '#city') {
  await page.locator(id).click()
  await page.getByRole('listbox').waitFor()
  await settle(page)
  await assertFocused(page.locator(searchable ? '.ui-select-search input' : id))
}

async function escapeInDialog(page) {
  const dialog = page.getByRole('dialog')
  for (const searchable of [false, true]) {
    await page.locator('#searchable').setChecked(searchable)
    await page.locator('#open').click()
    await openMenu(page, searchable)
    if (searchable) {
      const input = page.locator('.ui-select-search input')
      await input.dispatchEvent('compositionstart')
      await page.keyboard.press('Escape')
      await settle(page)
      assert.equal(await page.getByRole('listbox').isVisible(), true)
      await input.dispatchEvent('compositionend')
    }
    await page.keyboard.press('Escape')
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await settle(page)
    assert.equal(await dialog.isVisible(), true, 'The first Escape should only close the select')
    await assertFocused(page.locator('#city'))
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await assertFocused(page.locator('#open'))
  }
  await page.locator('#allow-escape').uncheck()
  await page.locator('#open').click()
  await openMenu(page, true)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await settle(page)
  assert.equal(await dialog.isVisible(), true)
  await assertFocused(page.locator('#city'))
}

async function calendarEscapeInDialog(page) {
  const dialog = page.locator('[aria-modal="true"]')
  const calendar = page.locator('.ui-calendar')
  const trigger = page.locator('.calendar-action')
  const note = page.locator('#note')
  for (const mode of ['click', 'Enter', 'ArrowDown', 'control', 'locked']) {
    await page.locator('#control').setChecked(mode === 'control')
    await page.locator('#allow-escape').setChecked(mode !== 'locked')
    await page.locator('#open').click()
    await note.fill('未保存的内容')
    if (mode === 'ArrowDown') await page.locator('#date').press('ArrowDown')
    else if (mode === 'Enter') await trigger.press('Enter')
    else await trigger.click()
    await calendar.waitFor()
    await settle(page)
    if (mode === 'ArrowDown') await assertFocused(calendar.locator('.ui-calendar-day[tabindex="0"]'))
    if (mode === 'Enter') await assertFocused(trigger)
    await page.keyboard.press('Escape')
    await calendar.waitFor({ state: 'hidden' })
    await settle(page)
    assert.equal(await dialog.isVisible(), true, mode + ' should dismiss only the calendar')
    assert.equal(await note.inputValue(), '未保存的内容')
    assert.equal(await page.locator('#date').inputValue(), '2026-08-24')
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
    await assertFocused(trigger)
    await page.keyboard.press('Escape')
    if (mode === 'locked') {
      await settle(page)
      assert.equal(await dialog.isVisible(), true)
      await assertFocused(trigger)
    } else {
      await dialog.waitFor({ state: 'hidden' })
      await assertFocused(page.locator('#open'))
    }
  }
}

async function tabInDialog(page) {
  for (const searchable of [true, false]) {
    await page.locator('#searchable').setChecked(searchable)
    await page.locator('#open').click()
    for (const [key, target] of [['Tab', '#next'], ['Shift+Tab', '#previous']]) {
      await openMenu(page, searchable)
      await page.keyboard.press(key)
      await page.getByRole('listbox').waitFor({ state: 'hidden' })
      await assertFocused(page.locator(target), (searchable ? 'Searchable' : 'Plain') + ' select, ' + key + '. ')
    }
    await openMenu(page, true, '#last')
    await page.keyboard.press('Tab')
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await assertFocused(page.locator('[role="dialog"] header button'))
    await page.keyboard.press('Shift+Tab')
    await assertFocused(page.locator('#last'))
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
}

async function selectWidth(page) {
  const trigger = page.getByRole('combobox')
  const menu = page.locator('.ui-select-menu')
  async function checkWidth() {
    await settle(page)
    const box = await menu.boundingBox()
    const available = await page.evaluate(() => document.documentElement.clientWidth - 16)
    const expected = Math.min(Math.max((await trigger.boundingBox()).width, 120), available)
    assert.ok(Math.abs(box.width - expected) < 1, 'Menu width ' + box.width + ' should be ' + expected)
    assert.ok(box.x >= 8 && box.x + box.width <= available + 8)
  }
  await page.setViewportSize({ width: 1200, height: 700 })
  await trigger.click()
  await checkWidth()
  await page.setViewportSize({ width: 360, height: 700 })
  await checkWidth()
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
  await trigger.click()
  await checkWidth()
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
  await page.locator('#container').evaluate(node => { node.style.width = '280px' })
  await trigger.click()
  await checkWidth()
  for (const width of [190, 80, 640, 240]) {
    await page.locator('#container').evaluate((node, w) => { node.style.width = w + 'px' }, width)
    await checkWidth()
  }
}

async function resizePagination(page, responsive) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.evaluate(() => {
    window.resizeErrors = []
    window.addEventListener('error', event => window.resizeErrors.push(event.message))
  })
  for (const width of [390, 820, 320, 1440, 375, 1000, 560]) {
    await page.setViewportSize({ width, height: 700 })
    await settle(page)
    const state = await page.locator('.ui-pagination').evaluate(node => {
      const style = getComputedStyle(node)
      const width = node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      return { width, simple: node.classList.contains('is-simple'), narrow: node.classList.contains('is-narrow') }
    })
    const simple = responsive && state.width < 390
    assert.equal(state.simple, simple)
    assert.equal(state.narrow, responsive && state.width < 620)
    if (simple) assert.equal(await page.locator('.ui-pagination-simple input').inputValue(), '3')
    else assert.equal(await page.locator('.ui-pagination [aria-current="page"]').getAttribute('data-page'), '3')
  }
  assert.deepEqual([...errors, ...await page.evaluate(() => window.resizeErrors)], [])
}

async function dateActions(page) {
  for (const picker of await page.locator('.ui-date-picker').all()) {
    const clear = picker.locator('.ui-date-action:not(.calendar-action)')
    const calendar = picker.locator('.calendar-action')
    const input = picker.locator('input')
    const toggle = await calendar.boundingBox()
    const field = await input.boundingBox()
    const icon = await picker.locator('.ui-date-icon').boundingBox()
    const rtl = await picker.evaluate(node => getComputedStyle(node).direction === 'rtl')
    const left = rtl ? toggle : icon
    const right = rtl ? icon : toggle
    assert.ok(left.x + left.width <= field.x && field.x + field.width <= right.x, 'Input must fit between the icon and actions')
    if (['只读', '禁止清除'].includes(await input.getAttribute('aria-label'))) {
      assert.equal(await clear.count(), 0)
      continue
    }
    const box = await clear.boundingBox()
    assert.ok(rtl ? box.x + box.width <= toggle.x : toggle.x + toggle.width <= box.x, 'Clear and calendar targets must not overlap')
    await clear.click({ position: { x: rtl ? box.width - 2 : 2, y: box.height / 2 } })
    assert.equal(await input.inputValue(), '')
    assert.equal(await calendar.getAttribute('aria-expanded'), 'false')
    assert.equal(await clear.count(), 0)
    await calendar.press('Enter')
    assert.equal(await calendar.getAttribute('aria-expanded'), 'true')
    const panel = page.locator('.ui-date-picker-panel-content:visible')
    await panel.waitFor()
    assert.equal(await panel.evaluate(node => node.scrollWidth <= node.clientWidth), true, 'Calendar must fit inside its panel')
    await calendar.press('Enter')
    assert.equal(await calendar.getAttribute('aria-expanded'), 'false')
    await panel.waitFor({ state: 'hidden' })
  }
}

async function segmentedBackground(page) {
  const colors = await page.getByRole('radiogroup').evaluate(node => [
    getComputedStyle(node).backgroundColor,
    getComputedStyle(node.querySelector('[aria-checked="true"]')).backgroundColor,
  ])
  assert.notEqual(colors[0], 'rgba(0, 0, 0, 0)')
  assert.notEqual(colors[0], colors[1])
}

async function segmentedFocus(page) {
  const next = page.locator('#next')
  const first = page.getByRole('radio', { name: '上海' })
  await first.focus()
  await first.evaluate(node => {
    node.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    document.querySelector('#next').focus()
  })
  await settle(page)
  await assertFocused(next)
  const beijing = page.getByRole('radio', { name: '北京' })
  assert.equal(await beijing.getAttribute('aria-checked'), 'true')
  await beijing.focus()
  await beijing.evaluate(() => {
    for (const key of ['ArrowRight', 'ArrowRight']) {
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    }
  })
  await assertFocused(first)
  assert.equal(await first.getAttribute('aria-checked'), 'true')
  for (const [key, label] of [['End', '深圳'], ['Home', '上海'], ['ArrowRight', '北京'], ['ArrowDown', '深圳']]) {
    await page.keyboard.press(key)
    await assertFocused(page.getByRole('radio', { name: label }))
  }
  await page.keyboard.press('Tab')
  await settle(page)
  await assertFocused(next)
}

export const componentRegressions = [
  ...['drawer', 'modal'].flatMap(scene => [
    { name: 'calendar-escape-' + scene, query: 'regression=calendar-' + scene, run: calendarEscapeInDialog },
    { name: 'select-escape-' + scene, query: 'regression=' + scene, run: escapeInDialog },
    { name: 'select-tab-' + scene, query: 'regression=' + scene, run: tabInDialog },
  ]),
  { name: 'select-responsive-width', query: 'regression=width', run: selectWidth },
  { name: 'pagination-resize', query: 'regression=pagination', run: page => resizePagination(page, true) },
  { name: 'pagination-fixed', query: 'regression=fixed', run: page => resizePagination(page, false) },
  { name: 'date-action-targets', query: 'regression=date', run: dateActions },
  { name: 'date-action-targets-rtl', query: 'regression=date&direction=rtl', run: dateActions },
  { name: 'segmented-background', query: 'regression=segmented', run: segmentedBackground },
  { name: 'segmented-focus', query: 'regression=segmented', run: segmentedFocus },
]
