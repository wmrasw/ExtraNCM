import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isConfigFieldVisible, validateConfigFields } from '../ui/src/config-validate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');

test('config-validate: visibleWhen hides/validates fields based on sibling values and defaults', () => {
  const props = {
    showExtra: { type: 'boolean', default: false },
    note: { type: 'string', required: true, visibleWhen: { field: 'showExtra', equals: true } },
    mode: { type: 'string', default: 'auto' },
    detail: { type: 'string', visibleWhen: { field: 'mode', in: ['auto', 'manual'] } },
    notOff: { type: 'string', visibleWhen: { field: 'mode', notEquals: 'off' } },
    flagged: { type: 'string', visibleWhen: { field: 'showExtra', truthy: true } }
  };
  assert.equal(isConfigFieldVisible(props.note, {}, props), false);
  assert.equal(isConfigFieldVisible(props.note, { showExtra: true }, props), true);
  assert.equal(isConfigFieldVisible(props.detail, {}, props), true);
  assert.equal(isConfigFieldVisible(props.detail, { mode: 'off' }, props), false);
  assert.equal(isConfigFieldVisible(props.notOff, { mode: 'off' }, props), false);
  assert.equal(isConfigFieldVisible(props.flagged, { showExtra: true }, props), true);
  assert.equal(isConfigFieldVisible({ type: 'string', visibleWhen: { field: 'missing', equals: 1 } }, {}, props), false);
  assert.equal(isConfigFieldVisible({ type: 'string', visibleWhen: { field: 'mode', weird: 1 } }, {}, props), true);
  assert.deepEqual(validateConfigFields(props, {}), {});
  assert.deepEqual(validateConfigFields(props, { showExtra: false, note: '' }), {});
  assert.deepEqual(validateConfigFields(props, { showExtra: true, note: '' }), { note: '必填' });
  assert.deepEqual(validateConfigFields(props, { showExtra: true, note: 'ok', mode: 'off' }), {});
});

test('config schema UI: visibleWhen filtering and collapsible groups are wired (metadata, defaultOpen, error auto-open)', () => {
  assert.ok(app.includes('isConfigFieldVisible'));
  assert.ok(app.includes("if (!isConfigFieldVisible(schema, cfgValues, props)) return;"));
  assert.ok(app.includes('const schemaGroups = selectedConfig.configSchema.groups'));
  assert.ok(app.includes('const [cfgGroupOpen, setCfgGroupOpen] = useState({});'));
  assert.ok(app.includes("const collapsible = groupMeta.collapsible === true;"));
  assert.ok(app.includes("const defaultOpen = groupMeta.defaultOpen !== false;"));
  assert.ok(app.includes("<summary onClick={(e) => { e.preventDefault(); toggleGroup(); }}"));
  assert.ok(app.includes("已折叠 ' + groups[group].length + ' 项，点击展开"));
  assert.ok(app.includes('groupMeta.description'));
  assert.ok(app.includes('setCfgGroupOpen({});'));
  assert.ok(app.includes('window.setTimeout(() => focusConfigField(errorNames[0]), 60);'));
  assert.ok(app.includes("String(plugin.slug || '') + '::' + firstGroup"));
  assert.ok(app.includes("String(selectedConfig.slug || '') + '::' + group"));
});
