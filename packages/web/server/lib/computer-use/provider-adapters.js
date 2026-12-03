import { asNonEmptyString, isRecord } from '../shared/guards.js';

export const translateProviderComputerAction = (provider, rawCall = {}) => {
  const family = (asNonEmptyString(provider) || 'spleen').toLowerCase();
  const input = isRecord(rawCall) ? rawCall : {};

  if (family === 'anthropic') {
    const action = (asNonEmptyString(input.action) || '').toLowerCase();
    const coord = Array.isArray(input.coordinate) ? input.coordinate : [];
    const startCoord = Array.isArray(input.start_coordinate) ? input.start_coordinate : [];
    const map = {
      screenshot: { kind: 'observe' },
      left_click: { kind: 'click', button: 'left', x: coord[0], y: coord[1] },
      double_click: { kind: 'double_click', button: 'left', x: coord[0], y: coord[1] },
      right_click: { kind: 'right_click', button: 'right', x: coord[0], y: coord[1] },
      middle_click: { kind: 'click', button: 'middle', x: coord[0], y: coord[1] },
      mouse_move: { kind: 'move', x: coord[0], y: coord[1] },
      left_click_drag: { kind: 'drag', fromX: startCoord[0], fromY: startCoord[1], x: coord[0], y: coord[1] },
      type: { kind: 'type', text: asNonEmptyString(input.text) || '' },
      key: { kind: 'chord', keys: (asNonEmptyString(input.text) || '').split('+').map((k) => k.trim()).filter(Boolean) },
      scroll: { kind: 'scroll', x: coord[0], y: coord[1], deltaX: Number(input.scroll_direction === 'left' ? -3 : input.scroll_direction === 'right' ? 3 : 0), deltaY: Number(input.scroll_direction === 'up' ? 3 : -3) * (Number(input.scroll_amount) || 3) },
      wait: { kind: 'wait', durationMs: (Number(input.duration) || 1) * 1000 },
    };
    return { ...(map[action] || { kind: action || 'observe' }), observationId: asNonEmptyString(input.observationId) };
  }

  if (family === 'openai') {
    const type = (asNonEmptyString(input.type) || '').toLowerCase();
    if (type === 'screenshot') return { kind: 'observe' };
    if (type === 'click') return { kind: 'click', button: asNonEmptyString(input.button) || 'left', x: input.x, y: input.y, observationId: asNonEmptyString(input.observationId) };
    if (type === 'double_click') return { kind: 'double_click', button: 'left', x: input.x, y: input.y, observationId: asNonEmptyString(input.observationId) };
    if (type === 'move') return { kind: 'move', x: input.x, y: input.y, observationId: asNonEmptyString(input.observationId) };
    if (type === 'drag' && Array.isArray(input.path) && input.path.length >= 2) {
      const first = input.path[0];
      const last = input.path[input.path.length - 1];
      return { kind: 'drag', fromX: first.x, fromY: first.y, x: last.x, y: last.y, observationId: asNonEmptyString(input.observationId) };
    }
    if (type === 'scroll') return { kind: 'scroll', x: input.x, y: input.y, deltaX: Number(input.scroll_x) || 0, deltaY: Number(input.scroll_y) || 0, observationId: asNonEmptyString(input.observationId) };
    if (type === 'type') return { kind: 'type', text: asNonEmptyString(input.text) || '' };
    if (type === 'keypress') return { kind: 'chord', keys: Array.isArray(input.keys) ? input.keys : [] };
    if (type === 'wait') return { kind: 'wait', durationMs: 1000 };
  }

  if (family === 'google' || family === 'gemini') {
    const name = (asNonEmptyString(input.name) || asNonEmptyString(input.kind) || '').toLowerCase();
    const args = isRecord(input.args) ? input.args : input;
    if (name === 'click_at') return { kind: 'click', button: 'left', x: args.x, y: args.y, observationId: asNonEmptyString(args.observationId) };
    if (name === 'type_text_at') return { kind: 'type', x: args.x, y: args.y, text: asNonEmptyString(args.text) || '', pressEnter: args.press_enter === true, observationId: asNonEmptyString(args.observationId) };
    if (name === 'scroll_at') return { kind: 'scroll', x: args.x, y: args.y, deltaY: args.direction === 'up' ? 4 : -4, observationId: asNonEmptyString(args.observationId) };
    if (name === 'key_combination') return { kind: 'chord', keys: Array.isArray(args.keys) ? args.keys : String(args.keys || '').split('+') };
  }

  return {
    ...input,
    kind: (asNonEmptyString(input.kind) || asNonEmptyString(input.action) || 'observe').toLowerCase(),
  };
};

export const detectModelComputerCapabilities = (modelInfo = {}) => {
  const provider = (asNonEmptyString(modelInfo.providerID) || '').toLowerCase();
  const id = (asNonEmptyString(modelInfo.id) || '').toLowerCase();
  const images = modelInfo.attachment === true
    || modelInfo.modalities?.input?.includes?.('image') === true
    || /(claude|gpt-4o|gpt-5|o3|o4|gemini|vl|vision|computer)/i.test(id);
  const nativeComputerUse = (provider.includes('anthropic') && /claude-(3-7|sonnet-4|opus-4)/i.test(id))
    || (provider.includes('openai') && /(computer-use|gpt-5|o3|o4)/i.test(id))
    || (provider.includes('google') && /gemini-(2\.5|3|4)/i.test(id));
  return {
    images,
    nativeComputerUse,
    genericFunctionTools: modelInfo.tool_call !== false,
    batchActions: nativeComputerUse,
    highResolutionScreenshots: images,
    browserSemantics: true,
    desktopSemantics: images,
  };
};
