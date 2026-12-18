// DeviceMap (ported in 05-08, D-06): lazy amCharts 4 world map, one pin per entry of `pins`.
// Vitest compiles SFCs for SSR (a node environment), so the real component is exercised two ways:
//   - markup: renderToString of the real SFC (role/aria-label/height/error fallback), as the
//     PlatformBullet spec does;
//   - behavior: the real SFC's script (props, watch, mounted, beforeUnmount, methods) mounted
//     through Vue's custom renderer over an in-memory node tree, with a render function that
//     mirrors the three template elements, and amCharts replaced by recording fakes.
// The full-browser map is gated by the shared device-map.spec.js in 05-10. Fixtures are synthetic.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRenderer, createSSRApp, defineComponent, h, nextTick, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { devicePins } from '../../src/utils/deviceGeo';

// ---- in-memory node tree -------------------------------------------------------------------
function createNodeOps() {
  const node = (type, extra) => ({ type, parent: null, children: [], ...extra });
  return {
    createElement: (tag) => node('el', { tag, props: {} }),
    createText: (text) => node('text', { text }),
    createComment: (text) => node('comment', { text }),
    setText: (n, text) => { n.text = text; },
    setElementText: (n, text) => { n.children = [node('text', { text, parent: n })]; },
    insert: (child, parent, anchor) => {
      child.parent = parent;
      const i = anchor ? parent.children.indexOf(anchor) : -1;
      if (i < 0) parent.children.push(child); else parent.children.splice(i, 0, child);
    },
    remove: (child) => {
      const p = child.parent;
      if (p) p.children.splice(p.children.indexOf(child), 1);
      child.parent = null;
    },
    parentNode: (n) => n.parent,
    nextSibling: (n) => (n.parent ? n.parent.children[n.parent.children.indexOf(n) + 1] || null : null),
    patchProp: (el, key, _prev, next) => { el.props[key] = next; },
    querySelector: () => null,
    setScopeId: () => {},
  };
}

const find = (n, pred) => {
  if (pred(n)) return n;
  for (const c of n.children) {
    const hit = find(c, pred);
    if (hit) return hit;
  }
  return null;
};

// ---- amCharts fakes ------------------------------------------------------------------------
const fake = vi.hoisted(() => {
  const state = { charts: [], failCreate: null };

  state.makeTemplate = () => {
    const t = {
      propertyFields: {},
      adapters: {},
      handlers: {},
      children: [],
      adapter: { add: (key, fn) => { t.adapters[key] = fn; } },
      events: { on: (name, fn) => { t.handlers[name] = fn; } },
      createChild: (Ctor) => {
        const child = new Ctor();
        child.states = { create: () => ({ properties: {} }) };
        t.children.push(child);
        return child;
      },
    };
    return t;
  };

  state.makeChart = () => {
    const chart = {
      pushed: [],
      series: { push(s) { chart.pushed.push(s); return s; } },
      chartContainer: {},
      events: { handlers: {}, on(name, fn) { this.handlers[name] = fn; } },
      ready: false,
      isReady() { return this.ready; },
      zoomToRectangle: vi.fn(),
      dispose: vi.fn(),
    };
    state.charts.push(chart);
    return chart;
  };
  return state;
});

fake.coreFactory = () => ({
  create: (container, Ctor) => {
    if (fake.failCreate) throw new Error(fake.failCreate);
    const chart = new Ctor();
    chart.container = container;
    return chart;
  },
  color: (c) => ({ color: c }),
  Circle: class Circle {},
  MouseCursorStyle: { pointer: 'pointer' },
});

vi.mock('@amcharts/amcharts4/core', () => fake.coreFactory());

vi.mock('@amcharts/amcharts4/maps', () => {
  class MapChart {
    constructor() { return fake.makeChart(); }
  }
  class MapPolygonSeries {
    constructor() { this.mapPolygons = { template: {} }; }
  }
  class MapImageSeries {
    constructor() {
      this.mapImages = { template: fake.makeTemplate() };
      this.data = [];
    }
  }
  class ZoomControl {}
  class Miller {}
  return { MapChart, MapPolygonSeries, MapImageSeries, ZoomControl, projections: { Miller } };
});

vi.mock('@amcharts/amcharts4-geodata/worldLow', () => ({ default: { type: 'FeatureCollection', features: [] } }));

// ---- helpers -------------------------------------------------------------------------------
const settle = async () => {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  }
};

async function loadDeviceMap() {
  return (await import('../../src/components/DeviceMap/DeviceMap.vue')).default;
}

// The SSR-compiled SFC carries ssrRender instead of render, so the client mount reuses its script
// and swaps in a render function with the same three elements as the template.
function clientVariant(DeviceMap) {
  return {
    ...DeviceMap,
    setup: undefined,
    ssrRender: undefined,
    render() {
      return h('div', { class: 'device-map', style: { height: this.height + 'px' } }, [
        h('div', { ref: 'chart', class: 'device-map-chart', role: 'img', 'aria-label': this.ariaLabel }),
        this.loadError ? h('div', { class: 'device-map-error', 'data-cy': 'device-map-error' }, 'The map could not be loaded.') : null,
      ]);
    },
  };
}

function mountMap(DeviceMap, props) {
  const { createApp } = createRenderer(createNodeOps());
  const root = { type: 'root', parent: null, children: [] };
  const pins = ref(props.pins);
  const Variant = clientVariant(DeviceMap);
  const Host = defineComponent({
    setup: () => () => h(Variant, { ...props, pins: pins.value }),
  });
  const app = createApp(Host);
  app.mount(root);
  return {
    root,
    pins,
    unmount: () => app.unmount(),
    chartDiv: () => find(root, (n) => n.type === 'el' && n.props.role === 'img'),
    errorDiv: () => find(root, (n) => n.type === 'el' && n.props['data-cy'] === 'device-map-error'),
  };
}

const DEVICES = [
  { udid: 'udid-ok-1', alias: 'Kitchen', lat: 50.08, lon: 14.43, rssi: -67, status: 'ok' },
  { udid: 'udid-zero', alias: 'Legacy', lat: 0, lon: 0 },
  { udid: 'udid-blank', alias: 'Blank', lat: ' ', lon: '' },
  { udid: 'udid-null', alias: 'Null', lat: null, lon: null },
  { udid: 'udid-ok-2', alias: 'Garage', lat: '-33.86', lon: '151.2', rssi: -80, status: 'ok' },
];

const imageSeriesOf = (chart) => chart.pushed.find((x) => x.mapImages);

describe('DeviceMap', () => {
  let DeviceMap;

  beforeEach(async () => {
    fake.charts.length = 0;
    DeviceMap = await loadDeviceMap();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fake.failCreate = null;
    // put the recording fake back after a test that made the core import throw
    vi.doMock('@amcharts/amcharts4/core', () => fake.coreFactory());
    vi.resetModules();
  });

  describe('markup', () => {
    const ssr = (props, DeviceMap) => renderToString(createSSRApp(DeviceMap, props));

    it.each([
      [0, 'Map with 0 device locations'],
      [1, 'Map with 1 device location'],
      [2, 'Map with 2 device locations'],
    ])('labels the chart div for %i pins', async (n, label) => {
      const html = await ssr({ pins: devicePins(DEVICES).slice(0, n) }, DeviceMap);
      expect(html).toMatch(new RegExp('<div class="device-map-chart" role="img" aria-label="' + label + '"[^>]*></div>'));
    });

    it('applies the height prop to the wrapper and shows no error before a failure', async () => {
      const html = await ssr({ pins: [], height: 200 }, DeviceMap);
      expect(html).toContain('class="device-map"');
      expect(html).toContain('style="height:200px;"');
      expect(html).not.toContain('data-cy="device-map-error"');
    });

    it('defaults the height to 360px', async () => {
      expect(await ssr({ pins: [] }, DeviceMap)).toContain('style="height:360px;"');
    });

    it('renders the load-error fallback with the frozen data-cy and text', async () => {
      const Failed = { ...DeviceMap, data: () => ({ loadError: true }) };
      const html = await ssr({ pins: [] }, Failed);
      expect(html).toContain('data-cy="device-map-error"');
      expect(html).toContain('The map could not be loaded.');
    });

    it('does not load or create anything during server rendering', async () => {
      await ssr({ pins: devicePins(DEVICES) }, DeviceMap);
      await settle();
      expect(fake.charts).toHaveLength(0);
    });
  });

  describe('pins', () => {
    it('creates one MapChart in the chart div and gives it one pin per usable location', async () => {
      const pins = devicePins(DEVICES);
      expect(pins.map((p) => p.udid)).toEqual(['udid-ok-1', 'udid-ok-2']);
      const m = mountMap(DeviceMap, { pins });
      await settle();
      expect(fake.charts).toHaveLength(1);
      const chart = fake.charts[0];
      expect(chart.container).toBe(m.chartDiv());
      expect(chart.projection.constructor.name).toBe('Miller');
      expect(chart.maxZoomLevel).toBe(64);
      const data = imageSeriesOf(chart).data;
      expect(data).toHaveLength(2);
      expect(data.map((d) => d.udid)).toEqual(['udid-ok-1', 'udid-ok-2']);
      expect(data[0]).toEqual({
        udid: 'udid-ok-1', latitude: 50.08, longitude: 14.43, tooltip: pins[0].tooltip,
      });
      // plain copies, not the caller's objects: amCharts keeps references to its data
      expect(data[0]).not.toBe(pins[0]);
      m.unmount();
    });

    it('draws no marker for devices without a usable location', async () => {
      const noLocation = DEVICES.filter((d) => d.udid !== 'udid-ok-1' && d.udid !== 'udid-ok-2');
      const pins = devicePins(noLocation);
      expect(pins).toEqual([]);
      const m = mountMap(DeviceMap, { pins });
      await settle();
      const chart = fake.charts[0];
      expect(imageSeriesOf(chart).data).toEqual([]);
      // no pins, no bounds: the map is never zoomed to a rectangle
      chart.ready = true;
      chart.events.handlers.ready();
      expect(chart.zoomToRectangle).not.toHaveBeenCalled();
      expect(m.chartDiv().props['aria-label']).toBe('Map with 0 device locations');
      m.unmount();
    });

    it('zooms to the pins once the chart is ready, with the minimum span for the mode', async () => {
      const pins = devicePins(DEVICES);
      const m = mountMap(DeviceMap, { pins });
      await settle();
      const chart = fake.charts[0];
      chart.events.handlers.ready();
      expect(chart.zoomToRectangle).toHaveBeenCalledTimes(1);
      const [north, east, south, west, level, center, duration] = chart.zoomToRectangle.mock.calls[0];
      expect(north).toBeGreaterThan(50.08);
      expect(south).toBeLessThan(-33.86);
      expect(east).toBeGreaterThan(151.2);
      expect(west).toBeLessThan(14.43);
      expect([level, center, duration]).toEqual([1, true, 0]);
      expect(chart.homeGeoPoint).toEqual({ latitude: (50.08 + -33.86) / 2, longitude: (151.2 + 14.43) / 2 });
      m.unmount();
    });

    it('replaces the series data when the pins prop changes', async () => {
      const m = mountMap(DeviceMap, { pins: devicePins(DEVICES).slice(0, 1) });
      await settle();
      const chart = fake.charts[0];
      expect(imageSeriesOf(chart).data).toHaveLength(1);
      chart.ready = true;
      m.pins.value = devicePins(DEVICES);
      await nextTick();
      expect(imageSeriesOf(chart).data).toHaveLength(2);
      expect(chart.zoomToRectangle).toHaveBeenCalledTimes(1);
      expect(m.chartDiv().props['aria-label']).toBe('Map with 2 device locations');
      m.unmount();
    });
  });

  describe('tooltips and selection', () => {
    it('reads the tooltip only from the pin and never evaluates placeholders', async () => {
      const hostile = devicePins([{ udid: 'u1', alias: '{udid} [bold]x[/]', lat: 10, lon: 10 }]);
      const m = mountMap(DeviceMap, { pins: hostile });
      await settle();
      const tpl = imageSeriesOf(fake.charts[0]).mapImages.template;
      expect(tpl.tooltipText).toBe('');
      const fromPin = tpl.adapters.tooltipText('', { dataItem: { dataContext: hostile[0] } });
      expect(fromPin).toBe(hostile[0].tooltip);
      expect(fromPin).toContain('{{udid}}');
      expect(fromPin).toContain('[[bold]]');
      // a non-string or missing context falls back to the incoming text
      expect(tpl.adapters.tooltipText('keep', { dataItem: { dataContext: { tooltip: 7 } } })).toBe('keep');
      expect(tpl.adapters.tooltipText('keep', { dataItem: null })).toBe('keep');
      m.unmount();
    });

    it('is not clickable by default', async () => {
      const m = mountMap(DeviceMap, { pins: devicePins(DEVICES) });
      await settle();
      const tpl = imageSeriesOf(fake.charts[0]).mapImages.template;
      expect(tpl.handlers.hit).toBeUndefined();
      m.unmount();
    });

    it('emits select with the udid of a clicked pin when clickable', async () => {
      const onSelect = vi.fn();
      const m = mountMap(DeviceMap, { pins: devicePins(DEVICES), clickable: true, onSelect });
      await settle();
      const tpl = imageSeriesOf(fake.charts[0]).mapImages.template;
      expect(tpl.cursorOverStyle).toBe('pointer');
      tpl.handlers.hit({ target: { dataItem: { dataContext: { udid: 'udid-ok-2' } } } });
      tpl.handlers.hit({ target: { dataItem: { dataContext: {} } } });
      tpl.handlers.hit({ target: { dataItem: null } });
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith('udid-ok-2');
      m.unmount();
    });
  });

  describe('lifecycle', () => {
    it('disposes the chart exactly once on unmount', async () => {
      const m = mountMap(DeviceMap, { pins: devicePins(DEVICES) });
      await settle();
      const chart = fake.charts[0];
      expect(chart.dispose).not.toHaveBeenCalled();
      m.unmount();
      expect(chart.dispose).toHaveBeenCalledTimes(1);
    });

    it('creates no chart when unmounted before the dynamic imports resolve', async () => {
      const m = mountMap(DeviceMap, { pins: devicePins(DEVICES) });
      m.unmount();
      await settle();
      expect(fake.charts).toHaveLength(0);
      expect(m.errorDiv()).toBeNull();
    });

    it('shows the load-error fallback and warns with the message only when the chart cannot be created', async () => {
      fake.failCreate = 'chart creation failed';
      const m = mountMap(DeviceMap, { pins: devicePins(DEVICES) });
      await settle();
      const err = m.errorDiv();
      expect(err).not.toBeNull();
      expect(err.children[0].text).toBe('The map could not be loaded.');
      expect(fake.charts).toHaveLength(0);
      expect(console.warn).toHaveBeenCalledTimes(1);
      // message only, never the error object or its stack
      expect(console.warn.mock.calls[0]).toEqual(['Device map unavailable:', 'chart creation failed']);
      // the chart div keeps its aria contract next to the fallback
      expect(m.chartDiv().props['aria-label']).toBe('Map with 2 device locations');
      m.unmount();
    });

    it('shows the load-error fallback when a dynamic import rejects', async () => {
      vi.resetModules();
      vi.doMock('@amcharts/amcharts4/core', () => { throw new Error('chunk load failed'); });
      const Fresh = await loadDeviceMap();
      const m = mountMap(Fresh, { pins: devicePins(DEVICES) });
      await vi.waitFor(() => expect(m.errorDiv()).not.toBeNull());
      expect(fake.charts).toHaveLength(0);
      expect(console.warn).toHaveBeenCalledTimes(1);
      expect(console.warn.mock.calls[0][0]).toBe('Device map unavailable:');
      expect(typeof console.warn.mock.calls[0][1]).toBe('string');
      m.unmount();
    });

    it('does not warn or show the fallback for an import failure after unmount', async () => {
      vi.resetModules();
      vi.doMock('@amcharts/amcharts4/core', () => { throw new Error('late failure'); });
      const Fresh = await loadDeviceMap();
      const m = mountMap(Fresh, { pins: [] });
      m.unmount();
      await settle();
      expect(console.warn).not.toHaveBeenCalled();
      expect(m.errorDiv()).toBeNull();
    });
  });
});
