/* Shared, DOM-free style dependency resolver. 0.3.69.
 * A fresh Lumen runtime only contains the base Anima stack. Several style cards
 * additionally need optional LoRAs, a fine-tuned UNet, or a checkpoint. Never
 * submit those styles until the running ComfyUI actually lists every file.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LumenStyleAvailability = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const TYPE_LABELS = { lora: "LoRA", unet: "底模 UNet", checkpoint: "Checkpoint" };

  function resolveRequirements(styleId, options) {
    const opts = options || {};
    const styleModels = opts.styleModels || {};
    const styles = opts.styles || {};
    const config = opts.config || {};
    const styleLoras = opts.styleLoras || {};
    const special = styleModels[styleId] || {};
    const base = styles[styleId] || {};
    if (!base.label && !Object.keys(special).length) return [];
    const requirements = [];
    const add = (type, name) => {
      const value = String(name || "").trim();
      if (!value && type !== "checkpoint") return;
      if (requirements.some((item) => item.type === type && item.name === value)) return;
      requirements.push({ type, name: value, label: TYPE_LABELS[type] || type });
    };
    const modelMode = special.modelMode || config.modelMode || "anima";
    if (modelMode === "checkpoint") add("checkpoint", special.checkpoint || config.checkpoint || "");
    else if (special.unet) add("unet", special.unet);
    // Mirrors the renderer's submission priority: style-specific override,
    // optional style-loras.json mapping, then the original style catalog.
    add("lora", special.lora || styleLoras[styleId] || base.lora || "");
    const stack = Array.isArray(special.loraStack) ? special.loraStack : (Array.isArray(base.loraStack) ? base.loraStack : []);
    for (const entry of stack) add("lora", entry && entry.name);
    return requirements;
  }

  function evaluate(styleId, options) {
    const opts = options || {};
    const requirements = resolveRequirements(styleId, opts);
    const known = opts.known !== false;
    const models = opts.models || {};
    const present = {
      lora: new Set(Array.isArray(models.loras) ? models.loras : []),
      unet: new Set(Array.isArray(models.unets) ? models.unets : []),
      checkpoint: new Set(Array.isArray(models.checkpoints) ? models.checkpoints : []),
    };
    const missing = known ? requirements.filter((item) => !item.name || !present[item.type].has(item.name)) : [];
    return { known, available: missing.length === 0, requirements, missing };
  }

  function summarize(options) {
    const styles = (options && options.styles) || {};
    const ids = Object.keys(styles);
    let available = 0;
    const unavailable = [];
    for (const id of ids) {
      const info = evaluate(id, options);
      if (info.available) available += 1;
      else unavailable.push({ id, label: styles[id].label || id, missing: info.missing });
    }
    return { total: ids.length, available, unavailable, known: (options && options.known) !== false };
  }

  return { TYPE_LABELS, resolveRequirements, evaluate, summarize };
});
