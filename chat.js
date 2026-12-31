(app, models, initial = null) => {
  const previous = globalThis.removeChatTranslate?.()
  // Tear down any prior isolated world instance left behind by a bridge reconnect.
  const instanceEpoch = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
  document.documentElement.dataset.chatTranslateEpoch = instanceEpoch
  document.dispatchEvent(new CustomEvent('chat-translate-replace', {detail: instanceEpoch}))

  const t3 = app === "t3code"
  const composer = t3 ? '[data-chat-composer-form]' : '[data-testid="agent-input-box"]'
  const sidePane = '[data-side-chat-pane]'
  const panelText = '[data-subagent-title],span.truncate.text-sm.font-medium,span.min-w-0.flex-1.truncate'
  const paneId = el => t3 ? el?.closest(sidePane)?.dataset.sideChatPane || '' : ''
  const inactive = '[inert],[hidden]'
  const editor = t3 ? '[data-testid="composer-editor"]' : '[data-lexical-editor=true][aria-label="Message input"]'
  const reply = t3 ? '[data-message-role=assistant]' : '[data-testid="agent-response"]'
  const prose = 'p,li,h1,h2,h3,h4,h5,h6,th,td,caption,figcaption,dt,dd,blockquote:not(:has(p,ul,ol,li))'
  const special = 'picture,img,video,audio,canvas,svg,iframe,object,embed,math,mjx-container,.katex,.mermaid,pre,code,kbd,samp,button,input,textarea,select,summary,[role=button],[role=img],[role=toolbar],[download],[data-attachment],[data-command],[data-mention],[data-lexical-decorator],[contenteditable=false],[aria-hidden=true],.sr-only'
  const faRe = /[\u0621-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc\u06c0-\u06d5]/
  const faGlobal = /[\u0621-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc\u06c0-\u06d5]/g
  const faWordGlobal = /[\u0621-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc\u06c0-\u06d5\u200c]+/g
  const zhRe = /[\u4e00-\u9fff]/
  const esAccent = /[áéíóúüñ¿¡]/i
  const esStop = /(?<!\p{L})(?:el|la|los|las|de|del|en|que|qué|por|para|con|una?|es|está|están|son|pero|como|cómo|más|también|sin|sobre|todo|esto|esta|este|estos|estas|eso|esa|puede|puedes|hacer|haz|archivo|código|ahora|aquí|arregla|revisa|funciona|necesito|quiero|dime|explica|cambia|muestra|usa|proyecto|dónde|cuál|cuándo|por favor|mi|tu|su|me|te|se|sí)(?!\p{L})/giu
  const enStop = /\b(?:the|is|are|was|were|have|has|will|would|can|could|should|this|that|with|from|into|not|but|and|for|your|you|all|now|in|of|to|on|at|by|as|or|if|it|be|do|we|my|so|up|fix|add|check|run|edit|ask|click|parse|error|file|code|bug|test|please|make|show|use|get|set|update|change|remove|create|fixed|added|updated|checked)\b/gi
  const bidiToken = /(?:https?:\/\/|www\.)\S+|[A-Za-z]:[\\/][\w./\\-]+|(?:[A-Za-z][A-Za-z0-9_.-]*\/)+[A-Za-z0-9_.-]+|[+-]?\d+(?:[.,:/-]\d+)*(?:%|(?:\s*(?:ms|s|px|KB|MB|GB|TB|Hz)\b))?|[A-Za-z][A-Za-z0-9_.+-]*(?:[ \t]+[A-Za-z0-9_.+-]+)*/g
  const hint = "\n\nPlease reply in English. Keep requested deliverables in their specified language."

  const I18N = {
    en: {
      dir: 'ltr', on: 'Translate on', off: 'Translate off',
      smart: 'Smart', auto: 'Auto', manual: 'Manual',
      smartTip: 'Translate in background, click to reveal',
      autoTip: 'Translate and display automatically',
      manualTip: 'Translate only when clicked',
      showAll: 'Show all', showOrigAll: 'Show originals',
      lastBtn: 'Translate last', restoreBtn: 'Restore draft',
      collapse: 'Collapse translator bar', expand: 'Expand translator bar',
      settings: 'Settings', settingsTitle: 'Translator Settings', close: 'Close',
      translating: 'Translating…', translatingMsg: 'Translating prompt…',
      switchPending: 'Switching after send…',
      rowIdle: 'Translate', rowQueued: 'Queued', rowBusy: 'Translating…',
      rowFailed: 'Retry', rowShowOrig: 'Show original', rowShowTr: 'Show translation',
      noReply: 'No reply found',
      draftReady: 'Draft ready — press Enter or Send again',
      msgChanged: 'Message or thread changed, not sent',
      replaceFail: 'Could not replace draft, not sent',
      notSent: 'not sent',
      errTokens: 'Code or numbers changed', errLang: 'Unexpected output language',
      errSensitive: 'Sensitive text or unclosed code fence', errSize: 'Max 10,000 characters',
      errTimeout: 'Timed out', errIncomplete: 'Incomplete translation',
      errAuth: 'API key or CLI sign-in required', errUrl: 'Use https:// or localhost URL',
      errModel: 'Model name required', errGeneric: 'Translation failed',
      secLang: 'Language', uiLang: 'Interface language', chatLang: 'Chat language (↔ English)',
      customLangPh: 'Or enter another language',
      secBehavior: 'Sending', reviewDraft: 'Review translated draft before sending',
      replyInEn: 'Ask assistant to reply in English',
      blockSensitive: 'Block sensitive text and unclosed code fences',
      secKeys: 'API Providers (Encrypted locally)',
      keySaved: 'Saved ••••••••', keyPlaceholder: 'Enter API key', clearKey: 'Clear',
      modelLabel: 'Model', secCli: 'Local CLI Models',
      effort: 'Effort', automatic: 'Model default', otherModel: 'Enter model ID', manualModel: 'Model list unavailable. Enter a model ID or reopen Settings to retry.',
      secCustom: 'Custom OpenAI-Compatible Providers',
      addCustom: 'Add provider', namePh: 'Name (e.g. DeepSeek)',
      urlPh: 'https://.../v1/chat/completions', modelPh: 'Model ID', keyOptPh: 'API key (optional for localhost)',
      remove: 'Remove', saveBtn: 'Save settings', testBtn: 'Test active provider',
      savedOk: 'Settings saved', testing: 'Testing…', testOk: 'Connected',
      cacheInfo: 'Cached blocks', providerAria: 'Translation provider', modeAria: 'Reply translation mode',
      usage: 'Usage', days: 'days', refresh: 'Refresh usage', day: 'Inspect day', loading: 'Loading usage…',
      empty: 'No translation calls recorded in this period.', unavailable: 'Usage unavailable. Try refreshing.',
      tokens: 'Total tokens', cached: 'Cached input', output: 'Output', fresh: 'Uncached input',
      calls: 'Calls', share: 'Input from cache', gap: 'No data',
      usageNote: 'Both apps · All providers. Gaps mean no reported tokens. Cache share shows how much input the provider reused. Quota savings depend on your plan.',
    },
    zh: {
      dir: 'ltr', on: '翻译已开', off: '翻译已关',
      smart: '智能', auto: '自动', manual: '手动',
      smartTip: '后台预翻译，点击显示译文',
      autoTip: '自动翻译并直接显示',
      manualTip: '仅在点击时翻译',
      showAll: '显示全部译文', showOrigAll: '显示全部原文',
      lastBtn: '翻译最新回复', restoreBtn: '恢复草稿',
      collapse: '收起翻译栏', expand: '展开翻译栏',
      settings: '设置', settingsTitle: '翻译设置', close: '关闭',
      translating: '翻译中…', translatingMsg: '正在翻译消息…',
      switchPending: '发送后切换对话…',
      rowIdle: '翻译', rowQueued: '排队中', rowBusy: '翻译中…',
      rowFailed: '重试', rowShowOrig: '查看原文', rowShowTr: '查看译文',
      noReply: '未找到回复',
      draftReady: '译文草稿已就绪，请再次按 Enter 或发送',
      msgChanged: '消息或会话已变更，未发送',
      replaceFail: '无法替换草稿，未发送',
      notSent: '未发送',
      errTokens: '代码或数字被改动', errLang: '输出语言不匹配',
      errSensitive: '包含敏感文本或未闭合代码块', errSize: '最多 10,000 字符',
      errTimeout: '请求超时', errIncomplete: '翻译不完整',
      errAuth: '需要 API 密钥或登录 CLI', errUrl: '仅支持 https:// 或 localhost 地址',
      errModel: '请填写模型名称', errGeneric: '翻译失败',
      secLang: '语言', uiLang: '界面语言', chatLang: '对话语言（↔ 英语）',
      customLangPh: '或输入其他语言',
      secBehavior: '发送行为', reviewDraft: '发送前先检查英文草稿',
      replyInEn: '要求助手用英语回复',
      blockSensitive: '拦截敏感文本和未闭合代码块',
      secKeys: 'API 服务商（本地加密保存）',
      keySaved: '已保存 ••••••••', keyPlaceholder: '输入 API 密钥', clearKey: '清除',
      modelLabel: '模型', secCli: '本地 CLI 模型',
      effort: '推理强度', automatic: '模型默认值', otherModel: '输入模型 ID', manualModel: '模型列表不可用。请输入模型 ID 或重新打开设置重试。',
      secCustom: '自定义 OpenAI 兼容服务商',
      addCustom: '添加服务商', namePh: '名称（如 DeepSeek）',
      urlPh: 'https://.../v1/chat/completions', modelPh: '模型 ID', keyOptPh: 'API 密钥（本地服务可留空）',
      remove: '删除', saveBtn: '保存设置', testBtn: '测试当前服务商',
      savedOk: '设置已保存', testing: '测试中…', testOk: '连接成功',
      cacheInfo: '已缓存段落', providerAria: '翻译服务商', modeAria: '回复翻译模式',
      usage: '用量', days: '天', refresh: '刷新用量', day: '查看单日用量', loading: '正在加载用量…',
      empty: '此期间没有翻译调用记录。', unavailable: '无法获取用量，请刷新重试。',
      tokens: '总词元数', cached: '缓存输入', output: '输出', fresh: '未缓存输入',
      calls: '调用次数', share: '输入缓存占比', gap: '无数据',
      usageNote: '汇总两个应用及所有服务商。空白表示无记录。缓存占比表示输入复用率，不能直接换算为订阅额度节省量。',
    },
    fa: {
      dir: 'rtl', on: 'ترجمه روشن', off: 'ترجمه خاموش',
      smart: 'هوشمند', auto: 'خودکار', manual: 'دستی',
      smartTip: 'ترجمه در پس‌زمینه، نمایش با کلیک',
      autoTip: 'ترجمه و نمایش خودکار',
      manualTip: 'ترجمه فقط با درخواست دستی',
      showAll: 'نمایش همهٔ ترجمه‌ها', showOrigAll: 'نمایش همهٔ متن‌های اصلی',
      lastBtn: 'ترجمهٔ آخرین پاسخ', restoreBtn: 'برگرداندن پیش‌نویس',
      collapse: 'جمع کردن نوار مترجم', expand: 'باز کردن نوار مترجم',
      settings: 'تنظیمات', settingsTitle: 'تنظیمات مترجم', close: 'بستن',
      translating: 'در حال ترجمه…', translatingMsg: 'در حال ترجمهٔ پیام…',
      switchPending: 'بعد از ارسال، گفتگو عوض می‌شود…',
      rowIdle: 'ترجمه', rowQueued: 'در صف ترجمه', rowBusy: 'در حال ترجمه…',
      rowFailed: 'تلاش مجدد', rowShowOrig: 'نمایش اصل', rowShowTr: 'نمایش ترجمه',
      noReply: 'پاسخی پیدا نشد',
      draftReady: 'پیش‌نویس آماده است؛ دوباره Enter یا ارسال بزن',
      msgChanged: 'پیام یا گفتگو عوض شد، ارسال نشد',
      replaceFail: 'متن جایگزین نشد، ارسال نشد',
      notSent: 'ارسال نشد',
      errTokens: 'کد یا عدد تغییر کرد', errLang: 'زبان خروجی اشتباه بود',
      errSensitive: 'متن حساس یا کد ناقص', errSize: 'حداکثر ۱۰ هزار نویسه',
      errTimeout: 'پاسخی نرسید', errIncomplete: 'ترجمه ناقص بود',
      errAuth: 'نیاز به کلید API یا ورود CLI', errUrl: 'فقط آدرس https یا localhost مجاز است',
      errModel: 'نام مدل لازم است', errGeneric: 'ترجمه انجام نشد',
      secLang: 'زبان', uiLang: 'زبان رابط کاربری', chatLang: 'زبان گفتگو (↔ انگلیسی)',
      customLangPh: 'یا نام زبان دیگری مثل عربی یا فرانسوی را بنویس',
      secBehavior: 'ارسال پیام', reviewDraft: 'بررسی پیش‌نویس انگلیسی قبل از ارسال',
      replyInEn: 'درخواست پاسخ انگلیسی از دستیار',
      blockSensitive: 'مسدود کردن متن حساس و بلوک کد بسته‌نشده',
      secKeys: 'سرویس‌های API (ذخیرهٔ رمزگذاری‌شده روی سیستم)',
      keySaved: 'ذخیره شده ••••••••', keyPlaceholder: 'کلید API را وارد کن', clearKey: 'حذف کلید',
      modelLabel: 'مدل', secCli: 'مدل‌های CLI محلی',
      effort: 'سطح استدلال', automatic: 'پیش‌فرض مدل', otherModel: 'ورود شناسهٔ مدل', manualModel: 'فهرست مدل‌ها در دسترس نیست. شناسه را وارد کنید یا تنظیمات را دوباره باز کنید.',
      secCustom: 'سرویس‌های سفارشی سازگار با OpenAI',
      addCustom: 'افزودن سرویس', namePh: 'نام (مثلاً DeepSeek)',
      urlPh: 'https://.../v1/chat/completions', modelPh: 'شناسهٔ مدل', keyOptPh: 'کلید API (برای localhost اختیاری)',
      remove: 'حذف', saveBtn: 'ذخیرهٔ تنظیمات', testBtn: 'تست سرویس فعال',
      savedOk: 'تنظیمات ذخیره شد', testing: 'در حال تست…', testOk: 'متصل شد',
      cacheInfo: 'بخش‌های ذخیره‌شده', providerAria: 'سرویس ترجمه', modeAria: 'حالت ترجمهٔ پاسخ',
      usage: 'مصرف', days: 'روز', refresh: 'به‌روزرسانی مصرف', day: 'بررسی روز', loading: 'در حال دریافت آمار…',
      empty: 'در این بازه درخواستی برای ترجمه ثبت نشده است.', unavailable: 'آمار در دسترس نیست. دوباره تلاش کنید.',
      tokens: 'کل توکن‌ها', cached: 'ورودی از کش', output: 'خروجی', fresh: 'ورودی بدون کش',
      calls: 'درخواست‌ها', share: 'سهم کش از ورودی', gap: 'بدون داده',
      usageNote: 'مجموع هر دو برنامه و همهٔ سرویس‌ها. جاهای خالی یعنی آماری ثبت نشده. سهم کش میزان استفادهٔ دوباره از ورودی را نشان می‌دهد و معادل صرفه‌جویی در سهمیه نیست.',
    },
    es: {
      dir: 'ltr', on: 'Traducción activa', off: 'Traducción inactiva',
      smart: 'Inteligente', auto: 'Automático', manual: 'Manual',
      smartTip: 'Traduce en segundo plano, clic para ver',
      autoTip: 'Traduce y muestra automáticamente',
      manualTip: 'Traduce solo al hacer clic',
      showAll: 'Mostrar todo', showOrigAll: 'Mostrar originales',
      lastBtn: 'Traducir último', restoreBtn: 'Restaurar borrador',
      collapse: 'Contraer barra', expand: 'Expandir barra',
      settings: 'Ajustes', settingsTitle: 'Ajustes del traductor', close: 'Cerrar',
      translating: 'Traduciendo…', translatingMsg: 'Traduciendo mensaje…',
      switchPending: 'Cambiando de chat tras el envío…',
      rowIdle: 'Traducir', rowQueued: 'En cola', rowBusy: 'Traduciendo…',
      rowFailed: 'Reintentar', rowShowOrig: 'Ver original', rowShowTr: 'Ver traducción',
      noReply: 'No se encontró respuesta',
      draftReady: 'Borrador listo: pulsa Enter o Enviar otra vez',
      msgChanged: 'El mensaje o chat cambió, no enviado',
      replaceFail: 'No se pudo reemplazar el borrador',
      notSent: 'no enviado',
      errTokens: 'El código o los números cambiaron', errLang: 'Idioma de salida incorrecto',
      errSensitive: 'Texto sensible o bloque sin cerrar', errSize: 'Máximo 10.000 caracteres',
      errTimeout: 'Tiempo agotado', errIncomplete: 'Traducción incompleta',
      errAuth: 'Se requiere clave API o iniciar sesión CLI', errUrl: 'Usa una URL https:// o localhost',
      errModel: 'Falta el nombre del modelo', errGeneric: 'Error de traducción',
      secLang: 'Idioma', uiLang: 'Idioma de la interfaz', chatLang: 'Idioma del chat (↔ inglés)',
      customLangPh: 'O escribe otro idioma',
      secBehavior: 'Envío', reviewDraft: 'Revisar borrador en inglés antes de enviar',
      replyInEn: 'Pedir al asistente que responda en inglés',
      blockSensitive: 'Bloquear texto sensible y bloques de código sin cerrar',
      secKeys: 'Proveedores API (cifrado local)',
      keySaved: 'Guardada ••••••••', keyPlaceholder: 'Introduce la clave API', clearKey: 'Borrar',
      modelLabel: 'Modelo', secCli: 'Modelos CLI locales',
      effort: 'Esfuerzo', automatic: 'Predeterminado', otherModel: 'Escribir ID del modelo', manualModel: 'Lista no disponible. Escribe el ID o vuelve a abrir Ajustes.',
      secCustom: 'Proveedores compatibles con OpenAI',
      addCustom: 'Añadir proveedor', namePh: 'Nombre (ej. DeepSeek)',
      urlPh: 'https://.../v1/chat/completions', modelPh: 'ID del modelo', keyOptPh: 'Clave API (opcional en localhost)',
      remove: 'Quitar', saveBtn: 'Guardar ajustes', testBtn: 'Probar proveedor activo',
      savedOk: 'Ajustes guardados', testing: 'Probando…', testOk: 'Conectado',
      cacheInfo: 'Bloques en caché', providerAria: 'Proveedor de traducción', modeAria: 'Modo de traducción',
      usage: 'Uso', days: 'días', refresh: 'Actualizar uso', day: 'Consultar día', loading: 'Cargando datos…',
      empty: 'No se registraron llamadas de traducción en este período.', unavailable: 'Datos no disponibles. Vuelve a actualizar.',
      tokens: 'Tokens totales', cached: 'Entrada en caché', output: 'Salida', fresh: 'Entrada sin caché',
      calls: 'Llamadas', share: 'Entrada reutilizada', gap: 'Sin datos',
      usageNote: 'Ambas aplicaciones y todos los proveedores. Los huecos indican días sin datos. La reutilización de entrada no equivale al ahorro de cuota.',
    },
  }

  // Scoped typography & RTL rules for translated blocks (RTL rules apply ONLY to [data-chat-rtl="1"]).
  document.getElementById('chat-translate-rtl-style')?.remove()
  const rtlStyle = document.createElement('style')
  rtlStyle.id = 'chat-translate-rtl-style'
  rtlStyle.textContent = `
    [data-chat-rtl="1"][data-chat-fa]:not(span),[data-chat-rtl="1"][data-chat-dir]{direction:rtl !important;unicode-bidi:isolate !important;text-align:right !important;font-family:Vazirmatn,"Vazirmatn UI",Tahoma,sans-serif !important;letter-spacing:0 !important;overflow-wrap:anywhere}
    span[data-chat-fa][data-chat-rtl="1"]{unicode-bidi:normal !important;font-family:Vazirmatn,"Vazirmatn UI",Tahoma,sans-serif !important;letter-spacing:0 !important}
    [data-chat-rtl="1"][data-chat-fa]:not(span),[data-chat-rtl="1"][data-chat-dir]:not(span){line-height:1.75}
    [data-chat-rtl="1"]:is(h1,h2,h3,h4,h5,h6){line-height:1.4 !important}
    [data-chat-fa] bdi,[data-chat-dir] bdi{unicode-bidi:isolate !important;direction:ltr !important;font-family:inherit}
    ul[data-chat-rtl-container],ol[data-chat-rtl-container]{direction:rtl !important;unicode-bidi:isolate !important;text-align:right !important;padding-left:0 !important;padding-inline-start:1.5em !important;padding-inline-end:0 !important}
    blockquote[data-chat-rtl-container]{direction:rtl !important;unicode-bidi:isolate !important;text-align:right !important;border-left-width:0 !important;border-inline-start:3px solid currentColor;padding-left:0 !important;padding-inline-start:1em !important}
    table[data-chat-rtl-container]{direction:rtl !important;unicode-bidi:isolate !important}
    table[data-chat-rtl-container] th,table[data-chat-rtl-container] td{text-align:right !important}
    [data-chat-rtl="1"][data-chat-dir] code,[data-chat-rtl="1"][data-chat-dir] kbd,[data-chat-rtl="1"][data-chat-dir] samp{unicode-bidi:isolate !important;direction:ltr !important;margin-inline:2px}
    [data-chat-rtl="1"][data-chat-dir] strong,[data-chat-rtl="1"][data-chat-dir] b,[data-chat-rtl="1"][data-chat-dir] em,[data-chat-rtl="1"][data-chat-dir] i{unicode-bidi:normal !important}
    [data-chat-rtl="1"][data-chat-dir] pre{direction:ltr !important;text-align:left !important;unicode-bidi:isolate !important;line-height:1.5 !important}
    [data-chat-fa]:not([data-chat-rtl="1"]):not(span):not(button):not(label),[data-chat-dir][data-chat-rtl="0"]:not(span):not(button):not(label){direction:ltr !important;unicode-bidi:isolate !important;text-align:left !important}${t3 ? '' : `
    :is(.prose,.markdown-body,.leading-relaxed,[data-testid="chat-message"],[data-testid="agent-response"]) :is(p,li,h1,h2,h3,h4,h5,h6,blockquote,ul,ol)[dir="ltr"]:not([data-chat-rtl="1"]):not([data-chat-rtl-container]){direction:ltr !important;unicode-bidi:isolate !important;text-align:left !important}`}
  `
  document.head.append(rtlStyle)

  // App-tailored palettes verified against WCAG 2.2 AA (>=4.5:1 text, >=3:1 borders/focus).
  const theme = t3 ? {
    barBg: '#1b1b1f', barBorder: '#2e2e36', barRadius: '12px', ctrlRadius: '6px',
    ctrlBg: '#24242a', ctrlHover: '#2d2d35', ctrlBorder: '#9294a4',
    fg: '#f2f2f5', muted: '#b4b4be',
    onBg: '#8fd6c4', onFg: '#0d1c19', focus: '#a8e0ff',
    chipBg: '#202026', chipHover: '#2a2a32', chipBorder: '#727280', chipFg: '#e4e4ea',
    menuBg: '#1f1f25', menuHover: '#2c2c35', menuSelBg: '#2b3a36',
    inputBg: '#141418', danger: '#ffaca7',
  } : {
    barBg: '#141d28', barBorder: '#2b3b4d', barRadius: '14px', ctrlRadius: '8px',
    ctrlBg: '#1b2736', ctrlHover: '#223143', ctrlBorder: '#94a7ba',
    fg: '#e6ecef', muted: '#a8bccb',
    onBg: '#98d5cb', onFg: '#0b1115', focus: '#9bd4cb',
    chipBg: '#16202c', chipHover: '#1f2e3f', chipBorder: '#5a7287', chipFg: '#dce6ee',
    menuBg: '#141d28', menuHover: '#1e2c3d', menuSelBg: '#1d3438',
    inputBg: '#0e151e', danger: '#ffaca7',
  }

  let providerMap = {...models}
  let providerInfo = initial?.providers || {
    models: {...models},
    builtinModels: {...models},
    efforts: {Codex: 'low', Antigravity: ''},
    hasKeys: {OpenRouter: false, NVIDIA: false},
    custom: [],
  }
  let cacheTotal = initial?.cacheTotal || 0
  let uiLang = 'en'
  let targetLang = 'fa'
  // The UI languages are independent of the translation target.
  const panelCopy = {
    providers: ['Providers','ارائه‌دهندگان','服务商','Proveedores'],
    models: ['Model selection','انتخاب مدل','选择模型','Selección de modelos'],
    switching: ['Switch model','تغییر مدل','切换模型','Cambiar modelo'],
    benchmark: ['Token savings','صرفه‌جویی در توکن','节省的词元','Ahorro de tokens'],
    help: ['Guided tour','راهنمای گام‌به‌گام','使用指南','Visita guiada'],
    switchNote: ['Choose a saved model for this app. Changes apply to the next translation.','مدل ذخیره‌شده را برای همین برنامه انتخاب کن. تغییر از ترجمهٔ بعدی اعمال می‌شود.','选择此应用中已保存的模型。下次翻译时生效。','Elige un modelo guardado para esta aplicación. Se usará en la próxima traducción.'],
    apiModels: ['API models','مدل‌های API','API 模型','Modelos de API'],
    loadingModels: ['Loading models…','در حال دریافت مدل‌ها…','正在加载模型…','Cargando modelos…'],
    pendingKey: ['Pending save','در انتظار ذخیره','等待保存','Pendiente de guardar'],
    saving: ['Saving…','در حال ذخیره…','正在保存…','Guardando…'],
    keySet: ['Key saved','کلید ذخیره شده','密钥已保存','Clave guardada'],
    next: ['Next','بعدی','下一步','Siguiente'],
    back: ['Back','قبلی','上一步','Anterior'],
    finish: ['Finish tour','پایان راهنما','完成','Terminar'],
    skip: ['Skip tour','رد کردن راهنما','跳过','Omitir guía'],
    start: ['Meet ChatTranslate','آشنایی با ChatTranslate','认识 ChatTranslate','Descubre ChatTranslate'],
    welcome: ['Open the bubbles beside your message box. Use the power icon to turn translation on. Hover or focus any icon to see its name.','روی حباب‌های کنار کادر پیام بزن و با دکمهٔ روشن و خاموش، ترجمه را فعال کن. برای دیدن نام هر دکمه، نشانگر را روی آن ببر یا با تب انتخابش کن.','点击输入框旁的气泡，用电源图标启用翻译。悬停或聚焦图标可查看名称。','Abre las burbujas junto al cuadro de mensaje. Activa la traducción con el botón de encendido. Pasa el cursor o enfoca un icono para ver su nombre.'],
    tourMode: ['Smart prepares translations in the background. Click the reply icon to reveal one. Auto shows translations immediately. Manual waits for your click.','حالت هوشمند ترجمه را در پس‌زمینه آماده می‌کند. با کلیک روی آیکون پاسخ، ترجمه را ببین. حالت خودکار آن را نمایش می‌دهد و حالت دستی فقط با کلیک ترجمه می‌کند.','智能模式在后台翻译，点击回复图标即可查看。自动模式直接显示译文，手动模式仅在点击后翻译。','Inteligente traduce en segundo plano. Pulsa el icono de la respuesta para verla. Automático la muestra al instante. Manual espera tu clic.'],
    tourSettings: ['Choose the interface and chat languages separately. Review drafts before sending or ask for English replies. The checkmark saves language changes.','زبان پنل و گفتگو را جدا انتخاب کن. می‌توانی ترجمه را قبل از ارسال ببینی یا پاسخ انگلیسی بخواهی. تغییر زبان را با تیک ذخیره کن.','分别设置界面和聊天语言。可在发送前检查译文，或要求用英语回复。点击对勾保存语言。','Elige por separado los idiomas de interfaz y chat. Revisa antes de enviar o pide respuestas en inglés. Guarda el idioma con la marca de verificación.'],
    tourProviders: ['Use a signed-in CLI or add a provider and save its key. The connection test sends a short sample to the active provider and may use quota.','از حساب واردشده در خط فرمان استفاده کن یا ارائه‌دهنده و کلیدش را ذخیره کن. آزمون اتصال یک نمونه به ارائه‌دهندهٔ فعال می‌فرستد و ممکن است سهمیه مصرف کند.','使用已登录的命令行工具，或添加服务商并保存密钥。连接测试会发送短示例，可能消耗额度。','Usa una sesión de CLI o guarda la clave de un proveedor. La prueba de conexión envía un ejemplo al proveedor activo y puede consumir cuota.'],
    tourModels: ['Set a model ID or choose a local CLI model and effort. Save to use these settings in both apps.','شناسهٔ مدل را بنویس یا مدل خط فرمان و سطح پردازش را انتخاب کن. تنظیمات ذخیره‌شده در هر دو برنامه اعمال می‌شوند.','输入模型 ID，或选择命令行模型和推理强度。保存后两个应用共用。','Escribe el ID del modelo o elige un modelo de CLI y su esfuerzo. Al guardar se aplica en ambas aplicaciones.'],
    tourSwitch: ['Switch between saved models for this app. The provider icon in the menu is a shortcut. Your main assistant stays unchanged.','بین مدل‌های ذخیره‌شدهٔ همین برنامه جابه‌جا شو. آیکون ارائه‌دهنده در منو هم همین کار را می‌کند. مدل دستیار اصلی تغییر نمی‌کند.','切换此应用已保存的模型，也可使用菜单中的服务商图标。主助手保持不变。','Cambia de modelo en esta aplicación con el icono de proveedor o desde este panel. El asistente principal no cambia.'],
    tourUsage: ['Inspect reported tokens by day and provider. Move across the chart or use the arrow keys. Gaps indicate missing reports.','توکن‌های گزارش‌شده را به تفکیک روز و ارائه‌دهنده ببین. روی نمودار حرکت کن یا کلیدهای جهت را بزن. جای خالی یعنی گزارشی نرسیده است.','按日期和服务商查看已报告的用量。移动光标或使用方向键查看图表。空白表示无报告。','Consulta los tokens por día y proveedor. Recorre el gráfico con el cursor o las flechas. Los huecos indican datos ausentes.'],
    tourBench: ['Compare the Persian and English versions of your saved text. Counts are calculated locally.','تعداد توکن‌های متن‌های ذخیره‌شده را به فارسی و انگلیسی مقایسه کن. شمارش روی همین دستگاه انجام می‌شود.','在本地比较已保存文本的波斯语和英语版本的词元数。','Compara los tokens de tus textos guardados en persa e inglés. El cálculo se realiza en tu equipo.'],
    fewer: ['fewer tokens with ChatTranslate','توکن کمتر با ChatTranslate','使用 ChatTranslate 节省的词元','menos tokens con ChatTranslate'],
    extra: ['more tokens with ChatTranslate','توکن بیشتر با ChatTranslate','使用 ChatTranslate 多用的词元','más tokens con ChatTranslate'],
    equal: ['Both versions used the same number of tokens.','تعداد توکن‌ها در هر دو زبان یکسان بود.','两个版本的词元数量相同。','Ambas versiones usaron la misma cantidad de tokens.'],
    persianMore: ['The same text in Persian would use {n} more tokens.','همین متن به فارسی {n} توکن بیشتر مصرف می‌کرد.','同样的文本使用波斯语会多用 {n} 的词元。','El mismo texto en persa usaría un {n} más de tokens.'],
    persianLess: ['The same text in Persian would use {n} fewer tokens.','همین متن به فارسی {n} توکن کمتر مصرف می‌کرد.','同样的文本使用波斯语会少用 {n} 的词元。','El mismo texto en persa usaría un {n} menos de tokens.'],
    savingsNote: ['Saved text pairs only · o200k_base · Excludes translator calls','فقط متن‌های ذخیره‌شده در هر دو زبان · ⁦o200k_base⁩ · بدون مصرف خود مترجم','仅统计已保存的双语文本 · o200k_base · 不含翻译调用','Solo textos guardados en ambos idiomas · o200k_base · Sin llamadas de traducción'],
    noSavings: ['No saved Persian–English pairs for this period.','در این بازه متنی به هر دو زبان فارسی و انگلیسی ذخیره نشده است.','此期间没有已保存的波斯语和英语文本对。','No hay textos guardados en persa e inglés en este periodo.'],
    providerDetails: ['Translator usage details','جزئیات مصرف مترجم','翻译用量详情','Detalles del uso del traductor'],
    tokenUnavailable: ['Token counts unavailable. If refreshing fails, run setup again while online.','شمارش توکن‌ها در دسترس نیست. اگر با تازه‌سازی درست نشد، در حالت آنلاین نصب را دوباره اجرا کنید.','无法统计词元。若刷新无效，请联网后重新运行安装程序。','Recuento de tokens no disponible. Si actualizar no funciona, vuelve a ejecutar el instalador con conexión a internet.'],
    errConflict: ['Providers changed in another window. Close and reopen settings to retry.','ارائه‌دهندگان در پنجرهٔ دیگری تغییر کرده‌اند. تنظیمات را ببندید و دوباره باز کنید.','其他窗口已更改服务商。请关闭并重新打开设置后重试。','Los proveedores han cambiado en otra ventana. Cierra y vuelve a abrir los ajustes.'],
    coverage: ['Calls with token counts','فراخوانی‌های دارای آمار توکن','已报告用量的调用','Llamadas con recuento de tokens'],
    legacy: ['Coverage unknown for older records','پوشش آمار قدیمی مشخص نیست','早期记录的覆盖率未知','Cobertura desconocida en registros antiguos'],
    rejected: ['Rejected results','نتایج ردشده','未通过验证','Resultados rechazados'],
    prompts: ['Prompt calls','درخواست‌های ترجمهٔ پیام','提示词调用','Llamadas de mensajes'],
    replies: ['Reply calls','درخواست‌های ترجمهٔ پاسخ','回复调用','Llamadas de respuestas'],
    period: ['Period','بازهٔ زمانی','时间范围','Periodo'],
    incomplete: ['Partial reports. Missing counts appear as a dash.','گزارش‌ها ناقص‌اند. خط تیره یعنی آماری در دسترس نیست.','报告不完整。缺失数据以短横线表示。','Informes parciales. Los datos ausentes se indican con un guion.'],
    both: ['Both apps · Reported tokens','هر دو برنامه · توکن‌های گزارش‌شده','两个应用 · 已报告的用量','Ambas aplicaciones · Tokens registrados'],
    selBtn: ['Translate selection (Alt+T)','ترجمهٔ متن انتخاب‌شده (Alt+T)','翻译选中内容 (Alt+T)','Traducir selección (Alt+T)'],
    copyTr: ['Copy translation','کپی ترجمه','复制译文','Copiar traducción'],
    copied: ['Copied','کپی شد','已复制','Copiado'],
    thinkLabel: ['Model thinking process','فرآیند فکر مدل','模型思考过程','Pensamiento del modelo'],
    thinkHint: ['Separate from Smart / Auto reply modes','جدا از حالت‌های هوشمند و خودکار پاسخ‌ها','独立于回复的智能/自动模式','Independiente de los modos de respuesta'],
    thinkOff: ['Off','خاموش','关闭','No'],
    thinkClick: ['Click','با کلیک','点击翻译','Al clic'],
    thinkAuto: ['Auto','خودکار','自动','Auto'],
  }
  for (const [i, lang] of ['en','fa','zh','es'].entries()) {
    for (const [key, values] of Object.entries(panelCopy)) I18N[lang][key] = values[i]
  }
  const tr = key => (I18N[uiLang] || I18N.en)[key] || I18N.en[key] || key

  // Unified 16x16 line-icon family (stroke-width 1.5, matching host IDE action controls).
  const glyph = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
  const ICONS = {
    brand: glyph('M13 14H8l-4 3v-3a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v1M6 8h7m-7 3h3 M18 10h1a3 3 0 0 1 3 3v8l-4-2h-4a3 3 0 0 1-3-3v-2m4 0h3'),
    power: glyph('M12 2.5v9M6.5 5.7a9 9 0 1 0 11 0'),
    off: glyph('M12 2.5v7M6 6a9 9 0 0 0 12 12M17.5 5.7a9 9 0 0 1 3 9.2M3 3l18 18'),
    settings: glyph('M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m-6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0'),
    smart: glyph('M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9H9Zm1 3h4m-2-4v-6m-2-2 2 2 2-2'),
    auto: glyph('M13 2 4 14h7l-1 8 10-13h-8z'),
    manual: glyph('M7 12V5a2 2 0 0 1 4 0v7-3a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v4c0 4-2 6-6 6h-1c-3 0-4-2-9-8a2 2 0 0 1 3-2l1 1'),
    models: glyph('m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5'),
    providers: glyph('m10 14 4-4m-6 1-2 2a4 4 0 0 0 6 6l3-3m1-3 2-2a4 4 0 0 0-6-6L9 8'),
    switching: glyph('M3 7h17l-4-4m5 14H4l4 4'),
    usage: glyph('M3 3v18h18M8 16v-5m5 5V5m5 11V8'),
    benchmark: glyph('M5 19a10 10 0 1 1 14 0H5Zm7-5 5-6M5 11h1m6-6v1m6 5h1m-9 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0'),
    help: glyph('M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M9 9a3 3 0 1 1 4.5 2.6C12 12.5 12 13 12 14m0 3h.01'),
    close: glyph('M6 6l12 12M6 18 18 6'),
    save: glyph('M4 13l5 5L20 6'),
    test: glyph('M2 12h5l3-8 4 16 3-8h5'),
    add: glyph('M4 12h16M12 4v16'),
    remove: glyph('M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'),
    copy: glyph('M9 9h11v11H9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'),
    previous: glyph('m15 5-7 7 7 7'),
    next: glyph('m9 5 7 7-7 7'),

    Codex: glyph('m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16'),
    Antigravity: glyph('M2 18c6 0 6-13 10-13s4 13 10 13M9 16l3-4 3 4'),
    OpenRouter: glyph('M2 12h4c6 0 5-6 10-6h5m-4-4 4 4-4 4M6 12c6 0 5 6 10 6h5m-4-4 4 4-4 4'),
    NVIDIA: glyph('M2 12s4-6 10-6c7 0 10 6 10 6s-3 6-10 6c-4 0-6-3-6-5a5 5 0 0 1 10-1c0 3-5 4-5 0'),

    translate: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4h6M5.5 2.5V4M7.2 4c-.6 2.7-2.2 4.8-4.5 6"/><path d="M4.2 6.5c.8 1.2 1.8 2.2 3 3"/><path d="M8.5 13.5 11 7.5l2.5 6"/><path d="M9.4 11.5h3.2"/></svg>',
    clock: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.2"/></svg>',
    spinner: '<svg class="spin" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5" opacity=".25"/><path d="M13.5 8A5.5 5.5 0 0 0 8 2.5"/></svg>',
    retry: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.3-3.4"/><path d="M13 2.5v2.8h-2.8"/></svg>',
    eye: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 8s2.3-4.2 6.2-4.2S14.2 8 14.2 8s-2.3 4.2-6.2 4.2S1.8 8 1.8 8Z"/><circle cx="8" cy="8" r="1.8"/></svg>',
    eyeOff: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.6 4a6.2 6.2 0 0 1 1.4-.2c3.9 0 6.2 4.2 6.2 4.2a11.3 11.3 0 0 1-2.1 2.6"/><path d="M9.5 11.9a6.4 6.4 0 0 1-1.5.3C4.1 12.2 1.8 8 1.8 8a11.4 11.4 0 0 1 2.4-2.8"/><path d="M2.5 2.5l11 11"/></svg>',
    last: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3.5h10a1.5 1.5 0 0 1 1.5 1.5v5.5A1.5 1.5 0 0 1 13 12H6.5L3 14v-2a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 3 3.5Z"/><path d="M8 6v3.5M6.3 8 8 9.7 9.7 8"/></svg>',
    undo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5h6.5a3.2 3.2 0 1 1 0 6.4H7"/><path d="M5.5 4 3 6.5 5.5 9"/></svg>',
  }

  const host = document.createElement('div')
  const extraLaunchers = new Map()
  let parkedDrafts = new WeakMap()
  host.id = "chat-translate-desktop"
  const ui = host.attachShadow({mode: 'closed'})
  // BEGIN GLISSE · npm run build:glass
  /* MIT License

Copyright (c) 2026 Kelvin Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
  const glassCSS = `
    .lg-glass { position: relative; background-color: var(--lg-glass); background-image: var(--lg-rim, none); background-size: 100% 100%; --lg-finish: brightness(var(--lg-gain, 1)) saturate(var(--lg-saturate, 1.5)); -webkit-backdrop-filter: blur(var(--lg-blur, 3px)) var(--lg-filter, var(--lg-finish)); backdrop-filter: blur(var(--lg-blur, 3px)) var(--lg-filter, var(--lg-finish)); box-shadow: inset 0 0 0 0.5px var(--lg-edge), 0 1px 3px var(--lg-drop); }
    .lg-glass[data-variant="regular"] { --lg-blur: 16px; }
    .lg-button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: var(--lg-control-size, 40px); padding: 0 var(--lg-control-pad, 16px); border: 0; border-radius: calc(var(--lg-control-size, 40px) / 2); color: var(--lg-foreground); font: inherit; font-size: var(--lg-control-font, 14px); cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; transition: background-color 200ms ease; --lg-glass: var(--lg-field-glass); --lg-glass-active: var(--lg-field-glass-active); --lg-saturate: var(--lg-field-saturate); --lg-gain: var(--lg-field-gain); --lg-rim-shine: var(--lg-field-shine); --lg-rim-lit: along; }
    .lg-button[data-icon="only"] { width: var(--lg-control-size, 40px); padding: 0; }
    .lg-button > svg { flex: none; width: 20px; height: 20px; }
  `
  const launcher = `<button type="button" class="lg-glass lg-button" data-icon="only" id="collapse" aria-controls="actions" aria-expanded="false">${ICONS.brand}</button>`
  const glassMenu = actions => `<div class="lg-glass" data-variant="regular" id="actions">${actions}</div>`
  // END GLISSE
  const glass = `${glassCSS}
    :host{color-scheme:dark;--lg-foreground:${theme.fg};--lg-glass:${theme.barBg}e6;--lg-edge:#ffffff4d;--lg-drop:#0004;
      --lg-field-glass:${theme.ctrlBg}e6;--lg-field-saturate:1.55;--lg-field-gain:1.1;--lg-blur:12px;
      --lg-rim:linear-gradient(155deg,#ffffff17,transparent 36%,transparent 70%,#ffffff09);
      --rim:inset 0 1px 0 #ffffff45,inset 0 -1px 0 #ffffff17,inset 0 0 0 1px #ffffff18,0 6px 20px #0003;
      font:400 14px/1.5 system-ui,"Segoe UI",sans-serif;letter-spacing:0;color:${theme.fg};text-align:start}
    *{box-sizing:border-box;letter-spacing:0}
    [hidden]{display:none!important}
    :lang(fa){font-family:Vazirmatn,"Vazirmatn UI",Tahoma,sans-serif}
    .lg-glass{box-shadow:var(--rim)}
    button{display:inline-flex;align-items:center;justify-content:center;position:relative;cursor:pointer;flex:none;margin:0;
      color:inherit;background:transparent;border:none;border-radius:12px;padding:0;width:36px;height:36px;
      font:inherit;transition:background-color .15s,color .15s,transform .12s}
    button svg{width:20px;height:20px;flex:none;pointer-events:none;transition:transform .18s ease}
    @media(hover:hover){button:enabled:hover{background-color:#ffffff18;color:#fff}button:enabled:hover svg{transform:translateY(-1px)}}
    button:enabled:active{transform:scale(.97)}
    button:disabled{opacity:.55;cursor:default}
    button[aria-pressed=true],button[aria-selected=true],button[aria-current=page]{background-color:${theme.menuSelBg};color:${theme.onBg};box-shadow:inset 0 0 0 1px ${theme.onBg}88}
    :focus-visible{outline:2px solid ${theme.focus};outline-offset:1px}
    @keyframes rise{from{opacity:0;transform:translateY(6px) scale(.97)}}
    @keyframes spin{to{transform:rotate(360deg)}}
    .spin{animation:spin 1s linear infinite}
    @media(prefers-reduced-motion:reduce){*,*::after{transition:none!important;animation:none!important;transform:none!important}}
    @media(prefers-reduced-transparency:reduce),(prefers-contrast:more){.lg-glass{background:${theme.barBg}!important;backdrop-filter:none}}
  `
  const dropdown = id => `<div class="dd" data-dd="${id}"><button id="${id}" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="dd-menu-${id}"></button>
    <div id="dd-menu-${id}" class="dd-menu lg-glass" role="listbox" hidden></div></div>`
  ui.innerHTML = `<style>${glass}
    :host{position:fixed;display:block;z-index:2147483645;width:40px;height:40px;pointer-events:none}
    .bar{position:relative;width:40px;height:40px}
    .bar[data-compact=true]{--lg-control-size:28px;width:28px;height:28px}
    [data-compact=true] #collapse>svg{width:18px;height:18px}
    [data-compact=true] #mini-busy{inset:2px}
    [data-compact=true] #actions{position:fixed;bottom:12px;left:auto;right:8px;max-height:calc(100vh - 64px)}
    #collapse,#actions,.dd-menu{pointer-events:auto;
      --lg-rim:linear-gradient(125deg,#ffffff1f,transparent 30%,transparent 68%,#ffffff0d);
      --rim:inset 0 1px 0 #ffffff66,inset 0 -1px 0 #ffffff26,inset 0 0 0 1px #ffffff20,0 6px 16px #0004}
    #actions,.dd-menu{--lg-glass:${theme.barBg}dc}
    #collapse svg{filter:drop-shadow(0 1px 1px #0005)}
    #collapse svg path{fill:currentColor;fill-opacity:.09}
    #collapse{--lg-blur:12px;color:${theme.fg};cursor:pointer}
    #collapse>svg{width:24px;height:24px}
    [data-on=true] #collapse{color:${theme.onBg}}
    [data-on=true] #collapse::after{content:"";position:absolute;right:2px;top:1px;width:7px;height:7px;background:${theme.onBg};border-radius:50%;border:2px solid ${theme.barBg}}
    #collapse[aria-expanded=true]{--lg-field-glass:${theme.menuSelBg};box-shadow:var(--rim),0 0 0 1px ${theme.onBg}}
    #actions,.dd-menu{position:absolute;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;border-radius:24px;
      animation:rise .19s cubic-bezier(.2,.8,.2,1);transform-origin:bottom}
    #actions{bottom:48px;left:-4px;max-height:var(--space);overflow:auto;overscroll-behavior:contain;scrollbar-width:none}
    .collapsed #actions{display:none}
    .dd-menu{position:fixed;z-index:2;max-height:calc(100vh - 16px);overflow-y:auto;scrollbar-width:none;overscroll-behavior:contain}
    .dd{display:flex}
    .dd-opt[aria-selected=true]::after{content:"";position:absolute;bottom:2px;width:8px;height:2px;background:currentColor;border-radius:3px}
    #mini-busy{position:absolute;inset:6px;display:grid;place-items:center;background:${theme.barBg};border-radius:50%;color:${theme.onBg};pointer-events:none}
    #mini-busy svg{width:22px;height:22px}
    #status{position:fixed;width:max-content;max-width:min(300px,100vw - 16px,var(--room,100vw));overflow-wrap:anywhere;border-radius:14px;padding:8px 12px;font-size:13px}
    [data-compact=true] #status{padding-block:4px;overflow:auto;pointer-events:auto}
    #status:empty{display:none}
    #actions hr{width:22px;height:1px;border:0;background:#ffffff30;margin:0;flex:none}
  </style>
  <section class="bar collapsed" lang="en" dir="ltr">
    ${launcher}
    <span id="mini-busy" hidden>${ICONS.spinner}</span>
    ${glassMenu(`<button id="power" type="button" aria-pressed="false"></button>
      ${dropdown('provider')}${dropdown('mode')}
      <button id="show" type="button" aria-pressed="false" hidden>${ICONS.eye}</button>
      <button id="last" type="button" hidden>${ICONS.last}</button>
      <button id="restore" type="button" hidden>${ICONS.undo}</button>
      <hr><button id="settings" type="button">${ICONS.settings}</button>
      <button id="help" type="button">${ICONS.help}</button>`)}
    <output id="status" class="lg-glass" role="status"></output>
  </section>`
  // A sibling of the scrollable strip keeps long option lists outside its clipping region.
  for (const list of ui.querySelectorAll('.dd-menu')) ui.querySelector('.bar').append(list)

  // Top-level Shadow DOM host for Settings popup so it escapes composer z-index / overflow clipping.
  document.getElementById('chat-translate-modal')?.remove()
  const modalHost = document.createElement('div')
  modalHost.id = 'chat-translate-modal'
  modalHost.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none'
  const modalUi = modalHost.attachShadow({mode: 'closed'})
  const sectionsUI = ['settings','providers','models','switching','usage','benchmark','help']
  const action = (id, icon) => `<button type="button" id="${id}">${ICONS[icon]}</button>`
  modalUi.innerHTML = `<style>${glass}
    .backdrop{position:fixed;inset:0;background:#060b1466;display:grid;place-items:center;padding:12px;pointer-events:auto}
    .dialog{width:min(640px,calc(100vw - 24px));height:min(572px,calc(100dvh - 24px));border-radius:24px;
      display:grid;grid-template-columns:68px minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden;
      --lg-glass:${theme.barBg}f2;--rim:inset 0 1px 0 #ffffff45,inset 0 0 0 1px #ffffff24,0 24px 80px #0005;
      animation:rise .19s ease;line-height:1.55}
    .dialog:lang(fa){font-size:15px;line-height:1.65}
    @media(max-width:540px){.dialog{height:min(688px,calc(100dvh - 24px))}}
    #rail{display:flex;flex-direction:column;align-items:center;gap:8px;grid-row:1/-1;background:#0002;border-inline-end:1px solid #ffffff15;padding:12px 4px;overflow:auto;scrollbar-width:none}
    #rail button{width:40px;height:40px;border-radius:14px}
    #rail-brand{display:flex;align-items:center;justify-content:center;flex:none;width:40px;height:40px;color:${theme.onBg};margin-bottom:12px}
    #rail-brand svg{width:28px;height:28px}
    #help-open{margin-top:auto}
    .dlg-head{display:flex;align-items:center;gap:8px;padding:12px 16px 12px 24px;padding-inline:24px 16px}
    .dlg-head h2{flex:1;margin:0;font-size:19px;font-weight:600;line-height:1.35}
    #tip{position:fixed;z-index:3;width:max-content;max-width:min(264px,100vw - 96px,var(--room,100vw));padding:8px 12px;font-size:13px;font-weight:500;
      border-radius:12px;pointer-events:none;overflow-wrap:anywhere;white-space:pre-line;animation:rise .12s ease;--lg-glass:${theme.ctrlBg}fa}
    #tip:lang(fa){font-size:15px;line-height:1.65}
    #tip[data-compact=true]{padding-block:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:none}
    #sel-pill{position:fixed;z-index:4;width:32px;height:32px;border-radius:50%;padding:0;pointer-events:auto;border:1px solid ${theme.chipBorder};--lg-glass:${theme.ctrlBg}f2;color:${theme.onBg};animation:rise .12s ease}
    #sel-pill svg{width:16px;height:16px}
    #sel-pop{position:fixed;z-index:4;width:min(380px,calc(100vw - 24px));max-height:min(280px,calc(100dvh - 24px));display:flex;flex-direction:column;gap:8px;padding:12px 14px;border-radius:18px;pointer-events:auto;--lg-glass:${theme.barBg}f5;animation:rise .14s ease}
    #sel-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
    #sel-head span{font-size:12px;font-weight:600;color:${theme.onBg};letter-spacing:0}
    #sel-pop:lang(fa) #sel-head span{font-size:15px}
    #sel-head div{display:flex;gap:4px}
    #sel-head button{width:28px;height:28px;border-radius:10px}
    #sel-head button svg{width:16px;height:16px}
    #sel-body{overflow:auto;font-size:14px;line-height:1.65;color:${theme.fg};overflow-wrap:anywhere;white-space:pre-wrap;scrollbar-width:thin}
    #sel-body[data-rtl=true]{direction:rtl;unicode-bidi:isolate;text-align:right;font-family:Vazirmatn,"Vazirmatn UI",Tahoma,sans-serif;font-size:15px;line-height:1.75}
    #sel-body bdi{unicode-bidi:isolate;direction:ltr}
    #sel-body[data-err=true]{color:${theme.danger}}
    #tour{text-align:center;align-items:center;justify-content:safe center}
    #tour-art{display:flex;gap:8px;align-items:center;padding:12px;border-radius:24px;--lg-glass:#ffffff09}
    #tour-art svg{width:28px;height:28px;margin:8px;color:${theme.muted}}
    #tour-art svg:first-child{width:40px;height:40px;color:${theme.onBg}}
    #tour h3,#tour p{margin:0}
    #tour-copy{max-width:380px;display:grid;gap:8px}
    #tour-copy p{color:${theme.muted};line-height:1.75}
    #tour-steps{display:flex;gap:5px}
    #tour-steps i{background:${theme.ctrlBorder};width:6px;height:6px;border-radius:4px}
    #tour-steps .current{width:18px;background:${theme.onBg}}
    #tour-controls{display:flex;gap:16px;align-items:center}
    [dir=rtl] #tour-prev,[dir=rtl] #tour-next:not([data-finish]){scale:-1 1}
    #tour-next,#dlg-save{background-color:${theme.onBg};color:${theme.onFg};box-shadow:inset 0 1px 0 #fff6}
    #switch-list{display:grid;gap:8px}
    #switch-list label{display:flex;gap:12px;align-items:center;cursor:pointer;padding:12px;border-radius:16px;background:#ffffff06;border:1px solid #ffffff17}
    #switch-list label:has(:checked){background:${theme.menuSelBg};border-color:${theme.onBg}}
    #switch-list label:hover{border-color:${theme.muted}}
    #switch-list svg{width:22px;height:22px;flex:none}
    #switch-list bdi{overflow-wrap:anywhere}
    #switch-list small{display:block;color:${theme.muted}}
    #switch-list input{margin-inline-start:auto;accent-color:${theme.onBg}}
    .dlg-body{min-width:0;min-height:0;display:flex;flex-direction:column;gap:16px;overflow:auto;overscroll-behavior:contain;padding:4px 24px 20px;scrollbar-width:thin}
    .dlg-body>*{flex:none;min-width:0}
    .group{display:flex;flex-direction:column;gap:12px}
    .group-title{font-size:14px;font-weight:600;margin:0}
    #sec-behavior,#sec-thinking{padding-top:16px;border-top:1px solid #ffffff18;margin-top:8px}
    #think-hint{font-size:12px;color:${theme.muted};margin-top:-6px}
    .dlg-foot{display:flex;align-items:center;gap:8px;padding:12px 20px;border-top:1px solid #ffffff14}
    .dlg-msg{flex:1;font-size:13px;color:${theme.muted};overflow-wrap:anywhere;max-height:72px;overflow:auto}
    .dlg-msg.err{color:${theme.danger}}
    #dlg-test,#c-add,#tour-prev,#usage-refresh{box-shadow:inset 0 0 0 1px ${theme.ctrlBorder};background-image:var(--lg-rim)}
    #usage-split,#usage-providers{display:grid;gap:8px}
    #usage-providers>div{display:grid;grid-template-columns:minmax(0,1.3fr) 1fr 1fr;gap:8px;align-items:center}
    #usage-providers bdi{overflow-wrap:anywhere}
    #usage-providers bdi:not(:first-child){text-align:end}
    #usage-period{width:auto}
    #usage[data-loading=true] #usage-status{min-height:196px;border-radius:18px;background:linear-gradient(#ffffff08 0 0) 0 0/100% 44px no-repeat,linear-gradient(#ffffff05 0 0) 0 64px/100% 136px no-repeat}
    .dialog :is(small,.field label,.dlg-msg,#usage small,#usage-note,#usage-status,#cli-status):lang(fa){font-size:15px;letter-spacing:0}
    @media(max-width:540px),(max-height:410px){
      .dialog{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto}
      #rail{flex-direction:row;justify-content:space-between;grid-row:2;gap:0;padding:4px 8px;margin:0 12px 12px;border:0;border-radius:16px}
      #rail-brand{display:none}
      #rail button{width:32px;height:36px;border-radius:12px}
      .dlg-head{padding:8px 12px 8px 16px;padding-inline:16px 12px}
      .dlg-body{padding-inline:16px}
      .dlg-foot{padding:8px 16px}
    }
    #usage{gap:14px;font-variant-numeric:tabular-nums}
    #usage .row{justify-content:space-between}
    #usage-summary,#usage-breakdown{display:grid;grid-template-columns:1.35fr 1fr .7fr;gap:8px;overflow-wrap:anywhere}
    #usage-summary>div,#usage-breakdown>div{display:grid;grid-row:span 2;grid-template-rows:subgrid;row-gap:0}
    #usage-breakdown{border-block:1px solid ${theme.barBorder};padding:12px 0}
    #usage small,#usage-note,#usage-status{font-size:12px;color:${theme.muted}}
    #usage-summary bdi,#usage-breakdown bdi{display:block;font-weight:550;font-size:15px}
    #usage-summary bdi{font-size:clamp(17px,4.6vw,24px)}
    #usage-data{display:grid;gap:14px}
    #usage-chart{position:relative;direction:ltr;margin:4px 8px 0 52px}
    #usage-plot{display:block;width:100%;height:146px;overflow:visible}
    #usage-day{position:absolute;inset:0;width:100%;height:146px;margin:0;cursor:crosshair;opacity:0}
    #usage-chart:has(:focus-visible){outline:2px solid ${theme.focus};outline-offset:5px}
    #usage-axis{display:flex;justify-content:space-between;margin-top:8px;font-size:11px;color:${theme.muted}}
    #usage-detail{background:${theme.ctrlBg};border-radius:${theme.ctrlRadius};padding:8px 10px;font-size:12px}
    #usage-detail span{display:inline-flex;gap:5px;align-items:center}
    #usage-detail span::before{content:'';width:14px;border-top:2px solid ${theme.onBg}}
    #usage-detail span:last-child::before{border-top:2px dashed #b6baff}
    #usage-status{padding:38px 0;text-align:center}
    @media(max-width:470px){#usage-summary,#usage-breakdown{grid-template-columns:1.23fr 1.1fr .8fr}#usage-breakdown bdi{font-size:13px}}
    .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    .field{display:flex;flex-direction:column;gap:4px;min-width:0}
    .field label{font-size:12px;color:${theme.muted}}
    .row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    input[type=text],input[type=password],select{width:100%;min-height:36px;padding:4px 12px;background:${theme.inputBg};color:${theme.fg};border:1px solid ${theme.ctrlBorder};border-radius:12px;font:inherit;letter-spacing:0}
    select{padding-inline:8px;cursor:pointer}
    @media(hover:hover){select:enabled:hover{border-color:${theme.fg}}}
    select:enabled:active{background:${theme.ctrlHover}}
    select:disabled{color:${theme.muted};cursor:default}
    .cli-row{grid-template-columns:minmax(0,2fr) minmax(100px,1fr)}
    #cli-status{color:${theme.muted};font-size:12px}
    #dialog:lang(fa) :is(.cli-row label,#savings,#savings small,#cli-status){font-size:15px;line-height:1.6;letter-spacing:0}
    @media(max-width:420px){.cli-row{grid-template-columns:minmax(0,1fr)}}
    #savings{display:grid;gap:8px;padding-block:20px 16px;border-block-start:1px solid ${theme.barBorder};overflow-wrap:anywhere}
    #savings h3{margin:0;font:inherit;font-size:16px;font-weight:600;line-height:1.5}
    #savings-total{display:block;font-size:36px;font-weight:600;color:${theme.onBg};line-height:1.25;width:fit-content}
    #savings[data-extra=true] #savings-total{color:${theme.danger}}
    #savings p{margin:0;font-size:15px;line-height:1.6}
    #savings small{margin-block-start:8px;line-height:1.6}
    #usage-details{border-block-start:1px solid ${theme.barBorder};padding-block:8px}
    #usage-details summary{cursor:pointer;padding-block:8px;font-weight:600}
    #usage-details summary:focus-visible{outline:2px solid ${theme.focus};outline-offset:2px}
    #usage-details summary:hover{color:${theme.onBg}}
    input::placeholder{color:${theme.muted};opacity:1}
    .seg{display:flex;flex-wrap:wrap;gap:4px;background:#0003;border-radius:14px;padding:4px}
    .seg label{flex:1;display:grid;place-items:center;position:relative;padding:6px 8px;border-radius:10px;font-size:13px;cursor:pointer}
    .seg input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
    .seg label:has(:focus-visible){outline:2px solid ${theme.focus}}
    .seg label:hover{background:#ffffff12}
    .seg label:has(:checked){background:${theme.menuSelBg};color:${theme.onBg};box-shadow:inset 0 0 0 1px ${theme.onBg}}
    .seg label:lang(fa){font-size:15px}
    .prov-card{padding:12px;border:1px solid #ffffff14;border-radius:16px;background:#ffffff05;display:flex;flex-direction:column;gap:12px}
    .prov-head,.custom-item{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:500}
    .pill-ok,#usage-summary>div:first-child bdi{color:${theme.onBg}}
    .pill-ok svg{display:block;width:20px;height:20px}
    .chk-row{display:flex;align-items:center;justify-content:space-between;gap:16px;cursor:pointer;user-select:none;min-height:32px}
    .chk-row input{appearance:none;order:1;position:relative;width:40px;height:24px;flex:none;margin:0;cursor:pointer;border-radius:16px;border:1px solid ${theme.ctrlBorder};background:${theme.inputBg};transition:background-color .15s}
    .chk-row input::after{content:"";position:absolute;inset-block-start:3px;inset-inline-start:3px;width:16px;height:16px;border-radius:50%;background:${theme.fg};transition:translate .16s ease}
    .chk-row input:checked{background:${theme.onBg};border-color:${theme.onBg}}
    .chk-row input:checked::after{translate:16px;background:${theme.onFg}}
    [dir=rtl] .chk-row input:checked::after{translate:-16px}
    .chk-row:hover input{border-color:${theme.fg}}
    .custom-meta{min-width:0;display:grid;overflow-wrap:anywhere}
    .custom-meta small{color:${theme.muted};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    @media(max-width:440px){.grid2{grid-template-columns:minmax(0,1fr)}}
    @media(forced-colors:active){.chk-row input{appearance:auto}.chk-row input::after{display:none}}
  </style>
  <div id="tip" class="lg-glass" role="tooltip" hidden></div>
  <button type="button" id="sel-pill" class="lg-glass lg-button" hidden>${ICONS.translate}</button>
  <div id="sel-pop" class="lg-glass" data-variant="regular" role="dialog" aria-label="ChatTranslate" hidden>
    <div id="sel-head"><span id="sel-title"></span><div><button type="button" id="sel-copy">${ICONS.copy}</button><button type="button" id="sel-close">${ICONS.close}</button></div></div>
    <div id="sel-body" aria-live="polite"></div>
  </div>
  <div id="backdrop" class="backdrop" hidden>
    <div id="dialog" class="dialog lg-glass" data-variant="regular" role="dialog" aria-modal="true" aria-labelledby="dlg-title" lang="en" dir="ltr">
      <nav id="rail"><span id="rail-brand">${ICONS.brand}</span>${sectionsUI.map(k => action(k+'-open',k)).join('')}</nav>
      <div class="dlg-head"><h2 id="dlg-title"></h2>${action('dlg-close','close')}</div>
      <div class="dlg-body" id="tour" hidden>
        <div id="tour-art" class="lg-glass"></div>
        <div id="tour-copy" aria-live="polite"><h3></h3><p></p></div>
        <div id="tour-steps" aria-hidden="true"></div>
        <div id="tour-controls">${action('tour-prev','previous')}<bdi id="tour-count" dir="ltr"></bdi>${action('tour-next','next')}</div>
      </div>
      <div class="dlg-body" id="switching" hidden>
        <small id="switch-hint"></small><div id="switch-list" role="radiogroup"></div>
      </div>
      <div class="dlg-body" id="usage" hidden>
        <div class="row"><select id="usage-period">${[7,30,90].map(days=>`<option value="${days}"></option>`).join('')}</select>
          ${action('usage-refresh','retry')}</div>
        <div id="usage-status" role="status"></div>
        <section id="savings" hidden aria-live="polite">
          <h3><bdi dir="ltr" id="savings-total"></bdi><span id="savings-label"></span></h3>
          <p id="savings-compare"></p>
          <small id="savings-note"></small>
        </section>
        <details id="usage-details" hidden>
          <summary></summary>
        <div id="usage-data">
          <small id="usage-caption"></small><div id="usage-summary"></div>
          <div id="usage-chart">
            <svg id="usage-plot" aria-hidden="true"></svg>
            <input id="usage-day" type="range" min="0" step="1">
            <div id="usage-axis" aria-hidden="true"></div>
          </div>
          <div id="usage-detail" class="row"><time></time><span></span><span></span></div>
          <div id="usage-breakdown"></div>
          <div id="usage-split"></div><div id="usage-providers"></div>
          <small id="usage-note"></small>
        </div>
        </details>
      </div>
      <div class="dlg-body" id="settings-body">
        <div class="group" id="general">
          <h3 id="sec-lang" class="group-title"></h3>
          <div class="field"><label id="lbl-ui-lang"></label>
            <div id="seg-ui-lang" class="seg" role="radiogroup" aria-labelledby="lbl-ui-lang">
              <label lang="en"><input type="radio" name="ui" value="en">English</label>
              <label lang="zh"><input type="radio" name="ui" value="zh">中文</label>
              <label lang="fa"><input type="radio" name="ui" value="fa">فارسی</label>
              <label lang="es"><input type="radio" name="ui" value="es">Español</label>
            </div>
          </div>
          <div class="field"><label id="lbl-chat-lang" for="custom-lang"></label>
            <div id="seg-chat-lang" class="seg" role="radiogroup" aria-labelledby="lbl-chat-lang">
              <label lang="fa"><input type="radio" name="chat" value="fa">فارسی</label>
              <label lang="zh"><input type="radio" name="chat" value="zh">中文</label>
              <label lang="es"><input type="radio" name="chat" value="es">Español</label>
            </div>
            <input id="custom-lang" type="text" maxlength="32" autocomplete="off">
          </div>
          <h3 class="group-title" id="sec-behavior"></h3>
          <label class="chk-row"><input id="review" type="checkbox"><span id="lbl-review"></span></label>
          <label class="chk-row"><input id="reply-en" type="checkbox"><span id="lbl-reply-en"></span></label>
          <label class="chk-row"><input id="block-sensitive" type="checkbox" checked><span id="lbl-block-sensitive"></span></label>
          <h3 class="group-title" id="sec-thinking"></h3>
          <small id="think-hint"></small>
          <div class="field">
            <div id="seg-think-mode" class="seg" role="radiogroup" aria-labelledby="sec-thinking">
              <label><input type="radio" name="think" value="off"><span id="lbl-think-off"></span></label>
              <label><input type="radio" name="think" value="click" checked><span id="lbl-think-click"></span></label>
              <label><input type="radio" name="think" value="auto"><span id="lbl-think-auto"></span></label>
            </div>
          </div>
        </div>
        <div class="group" id="providers" hidden>
          <h3 id="sec-keys" class="group-title"></h3>
          ${[['or','OpenRouter'],['nv','NVIDIA Build']].map(([id,name]) => `<div class="field">
            <label class="prov-head" for="key-${id}"><bdi>${name}</bdi><span id="${id}-badge" class="pill-ok" hidden>${ICONS.save}</span></label>
            <div class="row"><input id="key-${id}" type="password" dir="ltr" autocomplete="off" style="flex:1;min-width:120px">
            <button id="clr-${id}" type="button" hidden>${ICONS.remove}</button></div></div>`).join('')}
        </div>
        <div class="group" id="models" hidden>
          <div class="prov-card">
            <div class="prov-head"><span id="sec-cli"></span></div>
            ${[['cdx','Codex'],['agy','Antigravity']].map(([id, name]) => `<div class="grid2 cli-row">
              <div class="field"><label id="lbl-${id}" for="mod-${id}">${name}</label>
                <select id="pick-${id}" dir="ltr" hidden></select>
                <input id="mod-${id}" type="text" dir="ltr" maxlength="120" spellcheck="false">
              </div>
              <div class="field"><label for="effort-${id}"></label><select id="effort-${id}" dir="ltr"></select></div>
            </div>`).join('')}
            <small id="cli-status" role="status"></small>
          </div>
          <h3 class="group-title" id="api-models"></h3>
          <div class="grid2">
            <div class="field"><label for="mod-or">OpenRouter</label><input id="mod-or" type="text" dir="ltr"></div>
            <div class="field"><label for="mod-nv">NVIDIA Build</label><input id="mod-nv" type="text" dir="ltr"></div>
          </div>
          <div id="custom-models" class="group"></div>
        </div>
        <div class="group" id="custom" hidden>
          <h3 id="sec-custom" class="group-title"></h3>
          <div id="custom-list" class="group"></div>
          <div class="prov-card">
            <div class="grid2">
              <input id="c-name" type="text" dir="ltr" maxlength="40">
              <input id="c-model" type="text" dir="ltr" maxlength="120">
            </div>
            <input id="c-url" type="text" dir="ltr">
            <div class="row">
              <input id="c-key" type="password" dir="ltr" autocomplete="off" style="flex:1;min-width:160px">
              <button id="c-add" class="btn-sm" type="button"></button>
            </div>
          </div>
        </div>
      </div>
      <div class="dlg-foot">
        <span id="dlg-msg" class="dlg-msg" role="status"></span>
        ${action('dlg-test','test')}${action('dlg-save','save')}
      </div>
    </div>
  </div>`
  document.body?.append(modalHost)

  const $ = sel => ui.querySelector(sel) || modalUi.querySelector(sel)
  const bar = $('section.bar'), collapse = $('#collapse'), miniBusy = $('#mini-busy')
  const power = $('#power'), provider = $('#provider'), mode = $('#mode'), view = $('#show'), last = $('#last')
  const restore = $('#restore'), settingsBtn = $('#settings'), status = $('#status')
  const backdrop = $('#backdrop'), dialog = $('#dialog'), review = $('#review'), replyEn = $('#reply-en'), blockSensitive = $('#block-sensitive')
  const segUiLang = $('#seg-ui-lang'), segChatLang = $('#seg-chat-lang'), segThinkMode = $('#seg-think-mode'), customLang = $('#custom-lang')
  const rtlLangRe = /^(?:fa|persian|farsi|فارسی|ar|arabic|عربی|عربي|العربية|he|hebrew|עברית|ur|urdu|اردو|ps|pashto|ku|kurdish|ckb|sd|sindhi|yi|yiddish)(?=$|[\s-])/i
  const nonLatinLangRe = /^(?:zh|chinese|中文|ja|japanese|日本語|ko|korean|한국어|ru|russian|русский|uk|ukrainian|hi|hindi|th|thai|el|greek|bn|bengali|ta|tamil)(?=$|[\s-])/i
  const validLangRe = /^[A-Za-z0-9\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u0590-\u05FF\u0900-\u097F\u3040-\u9FFF\uAC00-\uD7AF -]{2,32}$/
  const langAliases = {en: 'en', english: 'en', fa: 'fa', persian: 'fa', farsi: 'fa', 'فارسی': 'fa', zh: 'zh', 'zh-cn': 'zh', chinese: 'zh', '中文': 'zh', es: 'es', spanish: 'es', 'español': 'es'}
  const isRtlLang = lang => rtlLangRe.test(lang)
  function cleanLang(v) {
    if (typeof v !== 'string') return ''
    const c = v.replace(/\s+/g, ' ').trim()
    if (Object.hasOwn(langAliases, c.toLowerCase())) return langAliases[c.toLowerCase()]
    if (!validLangRe.test(c) || c.split(' ').length > 3) return ''
    if (/^[\x00-\x7f]+$/.test(c) && c.length > 3 && !c.includes('-')) return c.toLowerCase().replace(/\b\w/g, m => m.toUpperCase())
    return c
  }
  function setupSeg(group, onPick) {
    const choices = [...group.querySelectorAll('input')]
    for (const input of choices) input.onchange = () => onPick?.(input.value)
    Object.defineProperty(group, 'value', {
      get: () => group.querySelector(':checked')?.value || '',
      set: v => { for (const input of choices) input.checked = input.value === v },
    })
    return group
  }
  const selUiLang = setupSeg(segUiLang)
  const selChatLang = setupSeg(segChatLang, () => { customLang.value = '' })
  let thinkMode = 'click'
  const selThinkMode = setupSeg(segThinkMode, val => {
    if (!['off', 'click', 'auto'].includes(val) || val === thinkMode) return
    thinkMode = val
    saveAppState()
    for (const row of [...rows.values()]) {
      if (row.kind !== 'thinking') continue
      if (thinkMode === 'off') { forget(row); continue }
      if (thinkMode === 'auto') {
        row.visible = true
        if (row.state === 'idle' || row.state === 'failed') { row.error = ''; row.state = 'queued' }
      } else if (row.state === 'queued') {
        row.state = 'idle'
      }
      updateButton(row)
    }
    refreshLayers()
    render()
    tick()
  })
  customLang.addEventListener('input', () => {
    if (customLang.value.trim()) selChatLang.value = ''
  })
  const keyOr = $('#key-or'), modOr = $('#mod-or'), clrOr = $('#clr-or'), orBadge = $('#or-badge')
  const keyNv = $('#key-nv'), modNv = $('#mod-nv'), clrNv = $('#clr-nv'), nvBadge = $('#nv-badge')
  const modCdx = $('#mod-cdx'), modAgy = $('#mod-agy')
  const cliFields = [['Codex', 'cdx', modCdx], ['Antigravity', 'agy', modAgy]]
  let cliData, cliRequest = 0
  const cliEdited = new Set()
  const customListEl = $('#custom-list'), cName = $('#c-name'), cUrl = $('#c-url'), cModel = $('#c-model'), cKey = $('#c-key'), cAdd = $('#c-add')
  const dlgSave = $('#dlg-save'), dlgTest = $('#dlg-test'), dlgClose = $('#dlg-close'), dlgMsg = $('#dlg-msg')
  const selPill = $('#sel-pill'), selPop = $('#sel-pop'), selTitle = $('#sel-title'), selBody = $('#sel-body'), selCopy = $('#sel-copy'), selClose = $('#sel-close')

  const layers = new Map()
  const owned = new WeakSet()
  const events = new AbortController()
  const options = {capture: true, signal: events.signal}

  // Custom accessible upward-opening popovers avoid Electron's native <select> blur-close bug in Antigravity.
  const tip = $('#tip')
  let tipTarget
  function hideTip() {
    tip.hidden = true
    tipTarget = null
  }
  function placeBubble(bubble, button, box) {
    const r = button.getBoundingClientRect()
    const onRight = box && r.left >= box.right
    const onLeft = box && r.right <= box.left
    const room = onRight ? innerWidth - r.right - 20 : onLeft ? r.left - 20 : 0
    bubble.style.setProperty('--room', room >= 144 ? room + 'px' : '100vw')
    const compact = !!box && bar.dataset.compact === 'true'
    if (bubble === tip && tip.dataset.compact !== String(compact)) tip.dataset.compact = String(compact)
    bubble.style.maxHeight = compact ? Math.max(box.top, innerHeight - box.bottom) + 'px' : ''
    const w = bubble.offsetWidth, h = bubble.offsetHeight
    const right = room >= w ? onRight : r.left < innerWidth / 2
    const x = Math.max(8, Math.min(innerWidth - w - 8, right ? r.right + 12 : r.left - w - 12))
    let y = bubble === status ? r.top - h - 8 : r.top + (r.height - h) / 2
    y = Math.max(8, Math.min(innerHeight - h - 8, y))
    // At a window edge, move past the composer before using the inward side.
    if (box && x < box.right && x + w > box.left && y < box.bottom && y + h > box.top) {
      const above = box.top >= h + 16 || box.top >= innerHeight - box.bottom
      y = above ? Math.max(0, box.top - h - 8) : Math.min(innerHeight - h, box.bottom + 8)
    }
    if (box && bubble === tip && status.textContent) {
      const s = status.getBoundingClientRect()
      if (x < s.right && x + w > s.left && y < s.bottom && y + h > s.top) {
        if (s.top < h + 16) return hideTip()
        y = s.top - h - 8
      }
    }
    bubble.style.left = x + 'px'
    bubble.style.top = y + 'px'
  }
  function showTip(button) {
    if (!button?.ariaLabel || !button.getClientRects().length) return
    if (tipTarget === button && !tip.hidden && tip.textContent === button.ariaLabel) return
    tipTarget = button
    tip.lang = uiLang
    tip.dir = tr('dir')
    tip.textContent = button.ariaLabel
    tip.hidden = false
    const root = button.getRootNode()
    placeBubble(tip, button, (root === ui ? activeBox : root.host?.composer)?.getBoundingClientRect())
  }
  function tooltips(root) {
    root.addEventListener('pointerover', e => {
      if (e.pointerType === 'mouse') showTip(e.target.closest?.('button'))
    })
    root.addEventListener('focusin', e => {
      if (e.target.matches('button:focus-visible')) showTip(e.target)
    })
    for (const type of ['pointerout', 'focusout']) {
      root.addEventListener(type, e => {
        if (!tipTarget || !e.relatedTarget || !tipTarget.contains(e.relatedTarget)) hideTip()
      }, true)
    }
    for (const type of ['pointerdown', 'scroll']) root.addEventListener(type, hideTip, true)
  }
  tooltips(ui)
  tooltips(modalUi)
  window.addEventListener('scroll', () => { hideTip(); hideSelection() }, {capture:true, passive:true, signal:events.signal})
  const menus = []
  function setupDropdown(btn, itemsFn, initialVal, onSelect) {
    const menu = $('#' + btn.getAttribute('aria-controls'))
    const icon = item => {
      if (btn === mode || ['OpenRouter','NVIDIA','Codex','Antigravity'].includes(item.value)) return ICONS[item.value]
      const hash = parseInt(hashText(item.value), 36)
      const dots = Array.from({length: 9}, (_, i) => (hash & (1 << i)) || i === 4
        ? `<circle cx="${6 + i%3*6}" cy="${6 + Math.floor(i/3)*6}" r="2" fill="currentColor"/>` : '').join('')
      return `<svg viewBox="0 0 24 24" aria-hidden="true">${dots}</svg>`
    }
    let current = initialVal
    let items = itemsFn()

    function close() {
      if (menu.contains(tipTarget)) hideTip()
      menu.hidden = true
      btn.setAttribute('aria-expanded', 'false')
    }
    function closeOthers() {
      for (const m of menus) if (m !== close) m()
    }
    function sync() {
      const item = items.find(x => x.value === current) || items[0]
      if (!item) return
      current = item.value
      btn.innerHTML = icon(item)
      const title = tr(btn === provider ? 'providerAria' : 'modeAria')
      menu.setAttribute('aria-label', title)
      btn.setAttribute('aria-label', title + ' · ' + item.label + ' · ' + item.title)
      btn.dataset.value = current
      for (const opt of menu.children) opt.setAttribute('aria-selected', String(opt.dataset.value === current))
    }
    function rebuild() {
      items = itemsFn()
      menu.replaceChildren()
      for (const item of items) {
        const opt = document.createElement('button')
        opt.type = 'button'
        opt.className = 'dd-opt'
        opt.setAttribute('role', 'option')
        opt.dataset.value = item.value
        opt.innerHTML = icon(item)
        opt.setAttribute('aria-label', item.label + ' · ' + item.title)
        opt.onclick = e => {
          e.stopPropagation()
          if (btn.disabled) { close(); return }
          const changed = current !== item.value
          current = item.value
          sync()
          close()
          btn.focus()
          if (changed) onSelect(current)
        }
        menu.append(opt)
      }
      sync()
    }
    function open() {
      if (btn.disabled) return
      closeOthers()
      menu.hidden = false
      btn.setAttribute('aria-expanded', 'true')
      btn.positionMenu()
      const selected = menu.querySelector('[aria-selected=true]')
      selected?.focus({preventScroll:true})
      if (selected) menu.scrollTop = selected.offsetTop - menu.clientHeight/2 + 18
    }
    btn.positionMenu = () => {
      if (menu.hidden) return
      const r = btn.getBoundingClientRect()
      menu.style.left = (r.left > innerWidth/2 ? r.left - 62 : r.right + 14) + 'px'
      menu.style.top = Math.max(8, Math.min(innerHeight - 8, r.bottom + 6) - menu.offsetHeight) + 'px'
    }
    btn.onclick = () => menu.hidden ? open() : close()
    for (const el of [btn, menu]) el.addEventListener('keydown', e => {
      if (e.key === 'Tab' && !menu.hidden) { close(); btn.focus(); return }
      if (e.key === 'Escape' && !menu.hidden) {
        e.preventDefault(); e.stopPropagation(); close(); btn.focus(); return
      }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        e.preventDefault(); e.stopPropagation()
        if (menu.hidden) { open(); return }
        const opts = [...menu.children]
        const i = opts.indexOf(ui.activeElement)
        opts[e.key === 'Home' ? 0 : e.key === 'End' ? opts.length-1 :
          (i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length]?.focus()
      }
    })
    Object.defineProperty(btn, 'value', {
      get: () => current,
      set: v => { if (items.some(x => x.value === v)) { current = v; sync() } },
    })
    btn.rebuild = rebuild
    menus.push(close)
    rebuild()
  }
  document.addEventListener('pointerdown', e => {
    const path = e.composedPath()
    if (!path.includes(host) && !path.includes(modalHost)) {
      closeBar()
      hideSelection()
    } else if (!selPop.hidden && !path.includes(selPop) && !path.includes(selPill)) {
      hideSelection()
    }
  }, {capture: true, signal: events.signal})
  ui.addEventListener('pointerdown', e => {
    if (!e.target.closest?.('.dd,.dd-menu')) for (const close of menus) close()
  }, {signal: events.signal})
  ui.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeBar(); collapse.focus() }
    e.stopPropagation()
  })
  ui.addEventListener('focusout', e => {
    if (e.relatedTarget && !ui.contains(e.relatedTarget) && e.relatedTarget !== modalHost && backdrop.hidden) closeBar()
  })

  const providerItems = () => Object.entries(providerMap).map(([name, model]) => ({
    value: name,
    label: name,
    title: name === 'Codex' && providerInfo.efforts?.Codex ? model + ' · ' + providerInfo.efforts.Codex : model,
  }))
  const modeItems = () => [
    {value: 'smart', label: tr('smart'), title: tr('smartTip')},
    {value: 'auto', label: tr('auto'), title: tr('autoTip')},
    {value: 'manual', label: tr('manual'), title: tr('manualTip')},
  ]

  function restoreEnglish(el) {
    if (el.dataset.chatPhOrig !== undefined) {
      el.placeholder = el.dataset.chatPhOrig
      delete el.dataset.chatPhOrig
    }
    if (el.dataset.chatDisplay !== undefined) {
      const value = el.dataset.chatDisplay
      if (value) el.style.setProperty('display', value, el.dataset.chatPriority || '')
      else el.style.removeProperty('display')
      delete el.dataset.chatDisplay
      delete el.dataset.chatPriority
    }
    if (el.dataset.chatDir !== undefined) {
      const d = el.dataset.chatDir
      if (d) el.setAttribute('dir', d)
      else el.removeAttribute('dir')
      if (el.dataset.chatAlign) el.style.textAlign = el.dataset.chatAlign
      else el.style.removeProperty('text-align')
      el.style.removeProperty('direction')
      el.style.removeProperty('unicode-bidi')
      if (el.dataset.chatLs) el.style.letterSpacing = el.dataset.chatLs
      else el.style.removeProperty('letter-spacing')
      if (el.dataset.chatLh) el.style.lineHeight = el.dataset.chatLh
      else el.style.removeProperty('line-height')
      delete el.dataset.chatDir
      delete el.dataset.chatRtl
      delete el.dataset.chatAlign
      delete el.dataset.chatLs
      delete el.dataset.chatLh
      if (!el.getAttribute('style')) el.removeAttribute('style')
    }
    for (const child of el.querySelectorAll('[data-chat-bidi]')) {
      const prevDir = child.dataset.chatBidiDir
      if (prevDir) child.setAttribute('dir', prevDir)
      else child.removeAttribute('dir')
      const prevBidi = child.dataset.chatBidiStyle
      if (prevBidi) child.style.unicodeBidi = prevBidi
      else child.style.removeProperty('unicode-bidi')
      if (child.dataset.chatBidiAlign !== undefined) {
        if (child.dataset.chatBidiAlign) child.style.textAlign = child.dataset.chatBidiAlign
        else child.style.removeProperty('text-align')
        delete child.dataset.chatBidiAlign
      }
      if (child.dataset.chatBidiLh !== undefined) {
        if (child.dataset.chatBidiLh) child.style.lineHeight = child.dataset.chatBidiLh
        else child.style.removeProperty('line-height')
        delete child.dataset.chatBidiLh
      }
      delete child.dataset.chatBidi
      delete child.dataset.chatBidiDir
      delete child.dataset.chatBidiStyle
      if (!child.getAttribute('style')) child.removeAttribute('style')
    }
  }

  const rows = new Map(), cache = new Map(), requests = new Map(), pending = new Map()
  const storePending = new Map(), lookedUp = new Set()
  const views = new Map()
  const unfinished = new Map()
  let choices = new Map(), seenIds = new Set(), knownThread = false
  let showAll = false
  let on = false, collapsed = true, sending = false, replay = false, generation = 0, seq = 0, storeSeq = 0
  let activeBox, route = location.href, draft, baseline = true, baselineCount = 0, baselineSettleAt = Date.now(), lastSendAt = 0, lastTickAt = 0
  let settleTimer = null
  let pendingSend = null
  const threadRow = t3 ? '[data-testid="sidebar-row-card"][data-sidebar-row]' : '[data-testid="conversation-row-sidebar"] a[href^="/c/"]'
  const rowKey = row => t3 ? row.dataset.sidebarRow : row.getAttribute('href')

  function threadKey() {
    const url = new URL(location.href)
    if (t3) return 't3:' + (url.hash || url.pathname).split('?')[0].replace(/(?!^)#.*$/, '').replace(/\/+$/, '')
    return 'ag:' + url.pathname.replace(/\/+$/, '')
  }
  const isChatThread = key => t3
    ? !/^t3:#?\/(?:settings|usage)(?:\/|$|\?)/i.test(key)
    : !/^ag:\/(?:customizations|automations|settings|plugins)(?:\/|$)/i.test(key)
  const isDraftRoute = key => t3
    ? /^t3:(?:#?\/?|#?\/new|#?\/draft(?:\/.*)?)$/i.test(key)
    : /^ag:\/?$/i.test(key)
  let thread = threadKey()
  let running = null

  const cacheKey = (direction, text) => JSON.stringify([direction, text])
  function remember(key, value) {
    cache.delete(key)
    if (cache.size >= 6000) cache.delete(cache.keys().next().value)
    cache.set(key, value)
  }

  function hashText(s) {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    return (h >>> 0).toString(36)
  }

  function postStore(payload) {
    if (typeof globalThis.chatStore === 'function') {
      try { globalThis.chatStore(JSON.stringify(payload)) } catch {}
    }
  }
  function callStore(payload, timeout = 15000) {
    if (typeof globalThis.chatStore !== 'function') return Promise.resolve({ok: false, error: 'offline'})
    return new Promise(resolve => {
      const id = ++storeSeq
      const timer = setTimeout(() => { storePending.delete(id); resolve({ok: false, error: 'timeout'}) }, timeout)
      storePending.set(id, res => { clearTimeout(timer); resolve(res || {}) })
      postStore({...payload, id})
    })
  }

  function saveAppState() {
    postStore({type: 'save', appState: {on, provider: provider.value, mode: mode.value, review: review.checked, replyEn: replyEn.checked, blockSensitive: blockSensitive.checked, thinkMode, uiLang, targetLang}})
  }

  setupDropdown(provider, providerItems, t3 ? 'Codex' : 'Antigravity', () => {
    saveAppState()
    render()
    pump()
  })
  setupDropdown(mode, modeItems, 'smart', () => {
    unfinished.clear()
    for (const id of [...choices.keys()]) if (!/^(?:side:[^:]+:)?thinking:/.test(id)) choices.delete(id)
    showAll = mode.value === 'auto'
    saveAppState()
    saveView(thread)
    for (const r of rows.values()) {
      if (r.kind === 'thinking') continue
      r.visible = showAll
      if (mode.value === 'manual' && r.state === 'queued') r.state = 'idle'
      else if (mode.value !== 'manual' && r.state === 'idle' && r.fresh) r.state = 'queued'
      updateButton(r)
    }
    render()
    pump()
  })

  // Hydrate persistent SQLite cache & settings, and migrate any live in-memory entries on reload.
  const seed = []
  if (Array.isArray(initial?.cache)) {
    for (const [d, src, res] of initial.cache) {
      const ld = cleanLang(d)
      if (ld && src && res) remember(cacheKey(ld, src), res)
    }
  }
  if (previous instanceof Map) {
    for (const [rawKey, val] of previous.entries()) {
      if (!val) continue
      try {
        const parsed = JSON.parse(rawKey)
        const [d, src] = parsed.length === 4 ? [parsed[2], parsed[3]] : parsed.length === 2 ? parsed : [null, null]
        const ld = cleanLang(d)
        if (ld && src) {
          const k = cacheKey(ld, src)
          if (cache.has(k)) continue
          seed.push([ld, src, val])
          // With SQLite available, let the bridge validate old reply entries before reuse.
          if (ld === 'en' || !Array.isArray(initial?.cache)) remember(k, val)
        }
      } catch {}
    }
  }
  if (initial?.views && typeof initial.views === 'object') {
    for (const [k, v] of Object.entries(initial.views)) {
      if (!v || typeof v !== 'object') continue
      views.set(k, {
        showAll: !!v.showAll,
        choices: new Map(Array.isArray(v.choices) ? v.choices : []),
        seen: new Set(Array.isArray(v.seen) ? v.seen : []),
      })
    }
  }
  if (initial?.appState && typeof initial.appState === 'object') {
    if (typeof initial.appState.on === 'boolean') on = initial.appState.on
    if (initial.appState.provider && Object.hasOwn(providerMap, initial.appState.provider)) provider.value = initial.appState.provider
    else on = false
    if (['smart', 'auto', 'manual'].includes(initial.appState.mode)) mode.value = initial.appState.mode
    if (typeof initial.appState.review === 'boolean') review.checked = initial.appState.review
    if (typeof initial.appState.replyEn === 'boolean') replyEn.checked = initial.appState.replyEn
    if (typeof initial.appState.blockSensitive === 'boolean') blockSensitive.checked = initial.appState.blockSensitive
    if (['off', 'click', 'auto'].includes(initial.appState.thinkMode)) thinkMode = initial.appState.thinkMode
    selThinkMode.value = thinkMode
    if (initial.appState.uiLang && initial.appState.uiLang in I18N) uiLang = initial.appState.uiLang
    const savedTarget = cleanLang(initial.appState.targetLang)
    if (savedTarget && savedTarget !== 'en') targetLang = savedTarget
  }

  function loadView(key) {
    const saved = views.get(key)
    knownThread = !!saved
    choices = saved ? new Map(saved.choices) : new Map()
    seenIds = saved ? new Set(saved.seen) : new Set()
    showAll = mode.value === 'smart' ? false : (saved ? saved.showAll : (mode.value === 'auto'))
  }
  function saveView(key) {
    const entry = {
      showAll,
      choices: new Map(choices),
      seen: new Set([...seenIds].slice(-300)),
    }
    views.delete(key)
    if (views.size >= 150) views.delete(views.keys().next().value)
    views.set(key, entry)
    postStore({
      type: 'save',
      thread: key,
      view: {showAll, choices: [...entry.choices.entries()].slice(-150), seen: [...entry.seen]},
    })
  }
  loadView(thread)
  for (const ev of ['pointerdown', 'mousedown', 'click']) host.addEventListener(ev, e => e.stopPropagation(), {signal: events.signal})
  if (seed.length) setTimeout(() => postStore({type: 'save', seed: seed.slice(0, 1000)}), 200)

  // Settings popup state & handlers
  let draftCustom = [], previousCustom = []
  const profile = ({name, url, model}) => ({name, url, model})
  let clearedKeys = new Set()

  function renderCustomList() {
    customListEl.replaceChildren()
    const customModels = $('#custom-models')
    customModels.replaceChildren()
    for (const [idx, item] of draftCustom.entries()) {
      const row = document.createElement('div')
      row.className = 'custom-item'
      const meta = document.createElement('div')
      meta.className = 'custom-meta'
      const title = document.createElement('span')
      title.dir = 'auto'
      title.textContent = item.name
      const modelField = document.createElement('label')
      modelField.className = 'field'
      const input = document.createElement('input')
      input.type = 'text'
      input.dir = 'ltr'
      input.maxLength = 120
      input.value = item.model
      input.oninput = () => { item.model = input.value.trim() }
      modelField.append(item.name, input)
      customModels.append(modelField)
      const sub = document.createElement('small')
      sub.dir = 'ltr'
      sub.textContent = item.url + (item.newKey ? ' · ' + tr('pendingKey') : item.hasKey ? ' · ' + tr('keySet') : '')
      meta.append(title, sub)
      const rm = document.createElement('button')
      rm.type = 'button'
      rm.className = 'btn-sm'
      rm.innerHTML = ICONS.remove
      rm.setAttribute('aria-label', tr('remove') + ' ' + item.name)
      rm.onclick = () => { draftCustom.splice(idx, 1); renderCustomList() }
      row.append(meta, rm)
      customListEl.append(row)
    }
  }

  function applyI18n() {
    const dir = tr('dir')
    bar.lang = dialog.lang = uiLang
    bar.dir = dialog.dir = dir
    provider.rebuild()
    mode.rebuild()
    for (const k of sectionsUI) $('#' + k + '-open').ariaLabel = tr(k)
    $('#rail').ariaLabel = tr('settingsTitle')
    last.ariaLabel = tr('lastBtn')
    restore.ariaLabel = tr('restoreBtn')
    settingsBtn.ariaLabel = tr('settings')
    $('#help').ariaLabel = tr('help')
    $('#sec-behavior').textContent = tr('secBehavior')
    $('#api-models').textContent = tr('apiModels')
    $('#switch-hint').textContent = tr('switchNote')
    $('#switch-list').ariaLabel = tr('switching')
    $('#usage-period').ariaLabel = tr('period')
    $('#usage-caption').textContent = tr('both')
    $('#usage-details summary').textContent = tr('providerDetails')
    $('#sec-lang').textContent = tr('secLang')
    $('#lbl-ui-lang').textContent = tr('uiLang')
    $('#lbl-chat-lang').textContent = tr('chatLang')
    customLang.placeholder = tr('customLangPh')
    $('#lbl-review').textContent = tr('reviewDraft')
    $('#lbl-reply-en').textContent = tr('replyInEn')
    $('#lbl-block-sensitive').textContent = tr('blockSensitive')
    $('#sec-thinking').textContent = tr('thinkLabel')
    $('#think-hint').textContent = tr('thinkHint')
    $('#lbl-think-off').textContent = tr('thinkOff')
    $('#lbl-think-click').textContent = tr('thinkClick')
    $('#lbl-think-auto').textContent = tr('thinkAuto')
    $('#sec-keys').textContent = tr('secKeys')
    $('#sec-cli').textContent = tr('secCli')
    $('#sec-custom').textContent = tr('secCustom')
    for (const badge of [orBadge, nvBadge]) badge.ariaLabel = tr('keySet')
    for (const [name, key, model, clear] of [['OpenRouter', keyOr, modOr, clrOr], ['NVIDIA', keyNv, modNv, clrNv]]) {
      key.setAttribute('aria-label', name + ' ' + tr('keyPlaceholder'))
      model.setAttribute('aria-label', name + ' ' + tr('modelLabel'))
      clear.setAttribute('aria-label', tr('clearKey') + ' ' + name)
    }
    cName.placeholder = tr('namePh')
    cUrl.placeholder = tr('urlPh')
    cModel.placeholder = tr('modelPh')
    cKey.placeholder = tr('keyOptPh')
    for (const field of [cName, cModel, cKey]) field.setAttribute('aria-label', field.placeholder)
    cUrl.setAttribute('aria-label', 'API URL')
    cAdd.innerHTML = ICONS.add
    cAdd.ariaLabel = tr('addCustom')
    dlgSave.ariaLabel = tr('saveBtn')
    dlgTest.ariaLabel = tr('testBtn') + ' · ' + provider.value
    selPill.ariaLabel = tr('selBtn')
    selCopy.ariaLabel = tr('copyTr')
    selClose.ariaLabel = tr('close')
    selPop.lang = uiLang
    selPop.dir = tr('dir')
    for (const r of rows.values()) updateButton(r)
  }

  function populateCli() {
    const models = providerInfo.builtinModels || providerMap
    for (const [name, id, input] of cliFields) {
      if (cliEdited.has(name)) continue
      const agy = name === 'Antigravity'
      const picker = $('#pick-' + id), effort = $('#effort-' + id), label = $('#lbl-' + id)
      const catalog = cliData?.catalog?.[name] || {}
      const saved = models[name] || (agy ? 'gemini-helium-low' : 'gpt-6-luna')
      const variant = agy && saved.match(/^((?:gemini|claude)-.+)-(none|low|medium|high|xhigh|max)$/)
      const base = variant ? variant[1] : saved
      const levels = cliData?.efforts?.[name] || []
      input.value = saved
      picker.replaceChildren(...Object.keys(catalog).map(m => new Option(m, m)), new Option(tr('otherModel'), ''))
      picker.hidden = !Object.keys(catalog).length
      picker.value = Object.hasOwn(catalog, base) ? base : ''
      label.htmlFor = picker.hidden ? input.id : picker.id
      input.setAttribute('aria-label', name + ' ' + tr('modelLabel'))
      effort.previousElementSibling.textContent = tr('effort')
      effort.setAttribute('aria-label', name + ' ' + tr('effort'))
      const update = selected => {
        input.hidden = !!picker.value
        const supported = catalog[picker.value] || levels
        const required = agy && picker.value && supported.length
        const choices = required ? [...supported] : ['', ...supported]
        if (picker.hidden && selected && !choices.includes(selected)) choices.push(selected)
        effort.replaceChildren(...choices.map(e => new Option(e || tr('automatic'), e)))
        effort.value = choices.includes(selected) ? selected : choices[0]
        effort.disabled = choices.length === 1
        if (picker.value) input.value = picker.value + (required ? '-' + effort.value : '')
      }
      update(agy ? providerInfo.efforts?.Antigravity || variant?.[2] || '' : providerInfo.efforts?.Codex ?? 'low')
      picker.onchange = () => {
        cliEdited.add(name)
        update(effort.value)
        if (!picker.value) input.select()
      }
      effort.onchange = () => { cliEdited.add(name); update(effort.value) }
      input.oninput = () => {
        cliEdited.add(name)
        if (agy) effort.value = input.value.match(/-(none|low|medium|high|xhigh|max)$/)?.[1] || ''
      }
    }
    const status = $('#cli-status')
    status.textContent = !cliData ? tr('loadingModels') : cliFields.some(([n]) => !Object.keys(cliData.catalog?.[n] || {}).length) ? tr('manualModel') : ''
    status.hidden = !status.textContent
  }

  function syncSettingsFields() {
    const bm = providerInfo.builtinModels || providerMap
    const hk = providerInfo.hasKeys || {}
    keyOr.value = ''
    keyOr.placeholder = hk.OpenRouter ? tr('keySaved') : tr('keyPlaceholder')
    orBadge.hidden = !hk.OpenRouter
    clrOr.hidden = !hk.OpenRouter
    modOr.value = bm.OpenRouter || 'openrouter/free'
    keyNv.value = ''
    keyNv.placeholder = hk.NVIDIA ? tr('keySaved') : tr('keyPlaceholder')
    nvBadge.hidden = !hk.NVIDIA
    clrNv.hidden = !hk.NVIDIA
    modNv.value = bm.NVIDIA || 'qwen/qwen4-35b-a3b'
    populateCli()
    draftCustom = (providerInfo.custom || []).map(c => ({...c}))
    previousCustom = draftCustom.map(profile)
    renderCustomList()
  }

  const usagePanel = $('#usage'), refresh = $('#usage-refresh')
  const scrub = $('#usage-day'), plot = $('#usage-plot'), usageStatus = $('#usage-status')
  let historyData, period = 7, usageRequest = 0

  let panel, tourIndex, openedFrom, newInstall
  const steps = [
    ['start','welcome','brand','power'],
    ['modeAria','tourMode','smart','auto','manual'],
    ['settingsTitle','tourSettings','settings','save'],
    ['providers','tourProviders','providers','test'],
    ['models','tourModels','models','Codex','Antigravity'],
    ['switching','tourSwitch','switching','OpenRouter','NVIDIA'],
    ['usage','tourUsage','usage','retry'],
    ['benchmark','tourBench','benchmark','help'],
  ]
  function tourStep(index) {
    tourIndex = index
    const [title, body, ...icons] = steps[index]
    const last = index === steps.length-1
    $('#tour-art').innerHTML = icons.map(k => ICONS[k]).join('')
    $('#tour-copy h3').textContent = tr(title)
    $('#tour-copy p').textContent = tr(body)
    $('#tour-steps').innerHTML = steps.map((_,i)=>`<i class="${i===index?'current':''}"></i>`).join('')
    $('#tour-count').textContent = (index+1).toLocaleString(uiLang) + ' / ' + steps.length.toLocaleString(uiLang)
    $('#tour-prev').disabled = index === 0
    $('#tour-prev').ariaLabel = tr('back')
    $('#tour-next').ariaLabel = tr(last ? 'finish' : 'next')
    $('#tour-next').innerHTML = ICONS[last ? 'save' : 'next']
    $('#tour-next').toggleAttribute('data-finish', last)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      $('#tour-copy').animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:180})
  }
  $('#tour-prev').onclick = () => tourStep(tourIndex-1)
  $('#tour-next').onclick = () => {
    if (tourIndex < steps.length-1) tourStep(tourIndex+1)
    else if (openedFrom === settingsBtn) {
      selectPanel('settings')
      $('#settings-open').focus()
    }
    else closeSettings()
  }
  function switchList() {
    const list = $('#switch-list')
    list.replaceChildren()
    for (const option of $('#dd-menu-provider').children) {
      const radio = document.createElement('input')
      radio.type = 'radio'
      radio.name = 'provider'
      radio.checked = option.dataset.value === provider.value
      radio.disabled = sending
      const label = document.createElement('label')
      const name = document.createElement('bdi')
      name.textContent = option.dataset.value
      const model = document.createElement('small')
      model.dir = 'ltr'
      model.textContent = providerMap[name.textContent]
      name.append(model)
      label.append(option.firstElementChild.cloneNode(true), name, radio)
      list.append(label)
      radio.onchange = () => {
        if (sending) { switchList(); return }
        provider.value = option.dataset.value
        saveAppState()
        render()
        pump()
      }
    }
  }
  function selectPanel(key) {
    hideTip()
    panel = key
    const data = key === 'usage' || key === 'benchmark'
    const form = ['settings','models','providers'].includes(key)
    $('#settings-body').hidden = !form
    $('#general').hidden = key !== 'settings'
    $('#providers').hidden = $('#custom').hidden = key !== 'providers'
    $('#models').hidden = key !== 'models'
    $('#switching').hidden = key !== 'switching'
    usagePanel.hidden = !data
    $('#tour').hidden = key !== 'help'
    $('.dlg-foot').hidden = !form
    dlgTest.hidden = key !== 'providers'
    dlgTest.ariaLabel = tr('testBtn') + ' · ' + provider.value
    dlgClose.ariaLabel = tr(key === 'help' ? 'skip' : 'close')
    $('#dlg-title').textContent = tr(key === 'settings' ? 'settingsTitle' : key)
    for (const section of sectionsUI) {
      const link = $('#' + section + '-open')
      if (key === section) link.setAttribute('aria-current','page')
      else link.removeAttribute('aria-current')
    }
    const body = $('.dlg-body:not([hidden])')
    body.scrollTop = 0
    if (data) {
      if (historyData || refresh.disabled) drawUsage()
      else loadUsage()
    }
    if (key === 'switching') switchList()
    if (key === 'help') tourStep(0)
    if (key === 'models' && !cliData && !cliLoading) loadModels()
  }
  for (const key of sectionsUI) $('#' + key + '-open').onclick = () => selectPanel(key)

  async function loadUsage() {
    const request = ++usageRequest
    historyData = null
    refresh.disabled = true
    usagePanel.dataset.loading = 'true'
    refresh.ariaLabel = tr('refresh')
    scrub.setAttribute('aria-label', tr('day'))
    $('#usage-note').textContent = tr('usageNote')
    usageStatus.textContent = tr('loading')
    drawUsage()
    const result = await callStore({type: 'usage'}, 15000)
    if (request !== usageRequest) return
    refresh.disabled = false
    usagePanel.dataset.loading = 'false'
    if (result.ok && Array.isArray(result.days)) historyData = result
    else usageStatus.textContent = tr('unavailable')
    drawUsage()
  }

  function drawSavings(start, locale) {
    const {today, pairs} = historyData
    if (pairs === null) usageStatus.textContent = tr('tokenUnavailable')
    if (!Array.isArray(pairs)) return
    let fa = 0, en = 0
    for (const row of pairs) {
      if (!row || typeof row.day !== 'string' || !Number.isSafeInteger(row.fa) ||
          !Number.isSafeInteger(row.en) || row.fa <= 0 || row.en <= 0) return
      if (row.day < start || row.day > today) continue
      fa += row.fa
      en += row.en
    }
    if (!fa) {
      usageStatus.textContent = tr('noSavings')
      return
    }
    const percent = new Intl.NumberFormat(locale, {style:'percent', maximumFractionDigits:1}).format
    const diff = fa - en
    const change = base => Math.abs(diff) / base < 0.0005 ? '<' + percent(0.001) : percent(Math.abs(diff) / base)
    $('#savings').dataset.extra = String(diff < 0)
    $('#savings-total').textContent = diff ? change(fa) : percent(0)
    $('#savings-label').textContent = tr(diff > 0 ? 'fewer' : diff < 0 ? 'extra' : 'equal')
    const compare = $('#savings-compare')
    compare.hidden = !diff
    if (diff) {
      const [before, after] = tr(diff > 0 ? 'persianMore' : 'persianLess').split('{n}')
      const amount = document.createElement('bdi')
      amount.dir = 'ltr'
      amount.textContent = change(en)
      compare.replaceChildren(before, amount, after)
    }
    $('#savings-note').textContent = tr('savingsNote')
    usageStatus.hidden = true
    $('#savings').hidden = false
  }

  function drawUsage() {
    const locale = uiLang === 'fa' ? 'fa-IR' : uiLang
    const number = new Intl.NumberFormat(locale).format
    $('#savings').hidden = true
    for (const option of $('#usage-period').options) option.textContent = number(+option.value) + ' ' + tr('days')
    $('#usage-period').value = period
    $('#usage-details').hidden = true
    usageStatus.hidden = false
    if (!historyData) return
    const end = Date.parse(historyData.today + 'T12:00Z')
    usageStatus.textContent = tr('unavailable')
    if (!Number.isFinite(end)) return
    const start = new Date(end - (period - 1) * 86400000).toISOString().slice(0, 10)
    drawSavings(start, locale)
    if (panel === 'benchmark') return
    const rows = new Map(historyData.days.map(d => [d.day, d]))
    const days = Array.from({length: period}, (_, i) => {
      const date = new Date(end - (period - 1 - i) * 86400000)
      return {date, row: rows.get(date.toISOString().slice(0, 10))}
    })
    const last = days.findLastIndex(d => d.row)
    if (last < 0) return
    $('#usage-details').hidden = false
    // The bridge already chose the local date. Keep the calendar day stable across time zones.
    const dateFormat = new Intl.DateTimeFormat(locale, {month:'short', day:'numeric', timeZone:'UTC'}).format
    const sum = key => days.reduce((n, d) => n + (d.row?.[key] || 0), 0)
    const tokens = sum('tokens'), input = tokens - sum('output'), cached = sum('cached')
    const calls = sum('calls')
    const legacy = days.some(d => d.row && d.row.measured == null)
    const completeCache = !legacy && sum('cacheReported') === calls
    const measured = sum('measured')
    const count = n => n || measured === calls ? number(n) : '—'
    const share = completeCache && input ? (cached / input).toLocaleString(locale, {style:'percent', maximumFractionDigits:1}) : '—'
    const metric = (label, value) => '<div><small>' + tr(label) + '</small><bdi>' + value + '</bdi></div>'
    $('#usage-summary').innerHTML = metric('tokens', count(tokens)) + metric('share', share) + metric('calls', number(calls))
    $('#usage-breakdown').innerHTML = metric('fresh', completeCache ? count(input-cached) : '—') + metric('cached', completeCache || cached ? count(cached) : '—') + metric('output', count(sum('output')))
    const split = $('#usage-split')
    const row = (label, value) => `<div class="row"><small>${tr(label)}</small><bdi dir="ltr">${value}</bdi></div>`
    split.innerHTML = row('prompts', number(sum('promptCalls'))) + row('replies', number(calls-sum('promptCalls'))) +
      row('rejected', number(sum('rejected'))) + row('coverage', legacy ? tr('legacy') : number(measured)+' / '+number(calls))
    const providers = new Map()
    for (const {row} of days) for (const p of row?.providers || []) {
      const current = providers.get(p.provider) || {calls:0,tokens:0,measured:0}
      current.calls += p.calls
      current.tokens += p.tokens
      current.measured += p.measured || 0
      providers.set(p.provider,current)
    }
    const list = $('#usage-providers')
    list.replaceChildren()
    const line = values => {
      const entry = document.createElement('div')
      for (const text of values) {
        const cell = document.createElement('bdi')
        cell.textContent = text
        entry.append(cell)
      }
      list.append(entry)
    }
    if (providers.size) line([tr('providers'),tr('calls'),tr('tokens')])
    for (const [name,p] of providers) line([name, number(p.calls), p.tokens || p.measured === p.calls ? number(p.tokens) : '—'])
    $('#usage-note').textContent = (completeCache && measured === calls ? '' : tr('incomplete')+' ') + tr('usageNote')

    const peak = Math.max(3, ...days.map(d => d.row?.tokens || 0))
    const step = 10 ** Math.floor(Math.log10(peak / 3))
    const max = 3 * step * Math.ceil(peak / (3 * step))
    const compact = new Intl.NumberFormat(locale, {notation:'compact', maximumFractionDigits:1}).format
    const x = i => (100 * i / (period - 1)) + '%'
    const y = n => 140 - 134 * n / max
    let svg = ''
    for (let i = 0; i <= 3; i++) {
      const level = max * i / 3
      svg += `<line x2="100%" y1="${y(level)}" y2="${y(level)}" stroke="${theme.barBorder}"/>
        <text x="-8" y="${y(level) + 4}" fill="${theme.muted}" text-anchor="end" font-size="11">${compact(level)}</text>`
    }
    svg += `<line id="day-cursor" y1="0" y2="146" stroke="${theme.muted}" stroke-dasharray="2 4"/>`
    const reported = (row, key) => row && (key === 'cached' ?
      row.cacheReported === row.calls || row.cached > 0 : row.tokens > 0 || row.measured === row.calls)
    for (const [key, color] of [['tokens', theme.onBg], ['cached', '#b6baff']]) {
      svg += `<g stroke="${color}" stroke-width="2" fill="${color}">`
      days.forEach(({row}, i) => {
        if (!reported(row,key)) return
        const prev = days[i - 1]?.row
        if (reported(prev,key)) svg += `<line x1="${x(i-1)}" y1="${y(prev[key])}" x2="${x(i)}" y2="${y(row[key])}" ${key === 'cached' ? 'stroke-dasharray="4 3"' : ''}/>`
        if (period === 7 || !reported(prev,key) || !reported(days[i+1]?.row,key)) svg += `<circle cx="${x(i)}" cy="${y(row[key])}" r="2"/>`
      })
      svg += `<circle id="point-${key}" fill="${theme.barBg}" r="4"/></g>`
    }
    plot.innerHTML = svg
    $('#usage-axis').innerHTML = [0, Math.floor((period-1)/2), period-1].map(i => '<bdi>' + dateFormat(days[i].date) + '</bdi>').join('')
    scrub.max = period - 1
    scrub.value = last
    scrub.oninput = () => {
      const i = +scrub.value, {date} = days[i]
      const row = days[i].row
      const cursor = $('#day-cursor')
      cursor.setAttribute('x1', x(i))
      cursor.setAttribute('x2', x(i))
      $('#usage-detail time').textContent = dateFormat(date) + (row ? '' : ' · ' + tr('gap'))
      for (const key of ['tokens', 'cached']) {
        const point = $('#point-' + key)
        point.style.display = reported(row,key) ? '' : 'none'
        point.setAttribute('cx', x(i))
        point.setAttribute('cy', y(row?.[key] || 0))
        const label = $(key === 'tokens' ? '#usage-detail span' : '#usage-detail span:last-child')
        label.textContent = tr(key) + ' ' + (reported(row,key) ? number(row[key]) : '—')
      }
      scrub.setAttribute('aria-valuetext', [...$('#usage-detail').children].map(el => el.textContent).join(', '))
    }
    scrub.oninput()
  }

  scrub.onpointermove = e => {
    if (e.pointerType === 'mouse') {
      scrub.value = Math.round(e.offsetX / scrub.clientWidth * (period - 1))
      scrub.oninput()
    }
  }
  $('#usage-period').onchange = e => {
    period = +e.target.value
    drawUsage()
  }
  refresh.onclick = loadUsage

  function openSettings(key = 'settings', first = false) {
    newInstall = first
    openedFrom = key === 'help' ? $('#help') : settingsBtn
    for (const close of menus) close()
    if (!modalHost.isConnected) document.body?.append(modalHost)
    selUiLang.value = uiLang
    selThinkMode.value = thinkMode
    if (['fa', 'zh', 'es'].includes(targetLang)) {
      selChatLang.value = targetLang
      customLang.value = ''
    } else {
      selChatLang.value = ''
      customLang.value = targetLang
    }
    clearedKeys.clear()
    cName.value = cUrl.value = cModel.value = cKey.value = ''
    cliEdited.clear()
    syncSettingsFields()
    dlgMsg.className = 'dlg-msg'
    dlgMsg.textContent = cacheTotal ? tr('cacheInfo') + ' · ' + cacheTotal.toLocaleString(uiLang) : ''
    backdrop.hidden = false
    selectPanel(key)
    const firstFocus = key === 'help' ? $('#tour-next') : selUiLang.querySelector(':checked') || dlgClose
    firstFocus.focus({preventScroll:true})
  }

  let cliLoading = false
  function loadModels() {
    const request = ++cliRequest
    cliLoading = true
    callStore({type: 'cliOptions'}, 25000).then(data => {
      if (request !== cliRequest || backdrop.hidden) return
      cliLoading = false
      cliData = data
      if (data.providers && !dlgSave.disabled) {
        providerInfo.builtinModels ||= {...providerMap}
        for (const [name] of cliFields) {
          providerInfo.builtinModels[name] = providerMap[name] = data.providers.builtinModels[name]
        }
        providerInfo.efforts = data.providers.efforts
        provider.rebuild()
      }
      populateCli()
    })
  }

  function closeSettings() {
    if (backdrop.hidden || dlgSave.disabled) return
    backdrop.hidden = true
    hideTip()
    cliRequest++
    cliLoading = false
    cliData = null
    usageRequest++
    refresh.disabled = false
    historyData = null
    if (newInstall) saveAppState()
    keyOr.value = keyNv.value = cKey.value = ''
    draftCustom = []
    if (collapsed) collapse.focus({preventScroll:true})
    else openedFrom.focus({preventScroll:true})
  }

  settingsBtn.onclick = e => { e.stopPropagation(); openSettings() }
  $('#help').onclick = () => openSettings('help')
  dlgClose.onclick = closeSettings
  let backdropDown = false
  backdrop.addEventListener('pointerdown', e => { e.stopPropagation(); backdropDown = e.target === backdrop })
  backdrop.addEventListener('click', e => {
    e.stopPropagation()
    if (backdropDown && e.target === backdrop) closeSettings()
    backdropDown = false
  })
  // Capture-phase keyboard isolation while Settings modal is open (blocks host Electron shortcuts + traps Tab/Escape).
  for (const ev of ['keydown', 'keyup', 'keypress']) {
    window.addEventListener(ev, e => {
      if (backdrop.hidden) return
      if (ev === 'keydown' && e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation(); closeSettings(); return
      }
      if (ev === 'keydown' && e.key === 'Tab') {
        const focusables = [...dialog.querySelectorAll(':is(button,input,select,summary):not([hidden]):not(:disabled)')]
          .filter(el => el.getClientRects().length && !el.closest('[inert]') &&
            (el.tagName === 'SUMMARY' || !el.closest('details:not([open])')) &&
            (el.type !== 'radio' || el.checked || !el.closest('[role=radiogroup]')?.querySelector(':checked')))
        if (focusables.length) {
          const idx = focusables.indexOf(modalUi.activeElement)
          if (e.shiftKey && (idx <= 0)) { e.preventDefault(); focusables.at(-1).focus() }
          else if (!e.shiftKey && (idx === focusables.length - 1 || idx < 0)) { e.preventDefault(); focusables[0].focus() }
        }
      }
      e.stopImmediatePropagation()
    }, {capture: true, signal: events.signal})
  }
  clrOr.onclick = () => { clearedKeys.add('OpenRouter'); keyOr.value = ''; keyOr.placeholder = tr('keyPlaceholder'); clrOr.hidden = true; orBadge.hidden = true }
  clrNv.onclick = () => { clearedKeys.add('NVIDIA'); keyNv.value = ''; keyNv.placeholder = tr('keyPlaceholder'); clrNv.hidden = true; nvBadge.hidden = true }
  const reservedProviders = new Set(['openrouter', 'nvidia', 'codex', 'antigravity', '__proto__'])
  cAdd.onclick = () => {
    const name = cName.value.trim().slice(0, 40), url = cUrl.value.trim(), model = cModel.value.trim().slice(0, 120), newKey = cKey.value.trim()
    if (!name || !url || !model || reservedProviders.has(name.toLowerCase())) { dlgMsg.className = 'dlg-msg err'; dlgMsg.textContent = tr('errModel'); return }
    if (!/^(?:https:\/\/[^/?#]+|http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$))/i.test(url) ||
        /[\\\s#]|^https?:\/\/[^/?]*@|[?&](?:api[_-]?key|key|token|secret|password)=/i.test(url)) {
      dlgMsg.className = 'dlg-msg err'; dlgMsg.textContent = tr('errUrl'); return
    }
    const existing = draftCustom.find(c => c.name.toLowerCase() === name.toLowerCase())
    if (!existing && draftCustom.length >= 20) { dlgMsg.className = 'dlg-msg err'; dlgMsg.textContent = tr('errSize'); return }
    draftCustom = draftCustom.filter(c => c.name.toLowerCase() !== name.toLowerCase())
    const sameEndpoint = existing?.url === url
    draftCustom.push({name, url, model, hasKey: sameEndpoint && existing.hasKey,
      newKey: newKey || (sameEndpoint ? existing.newKey : '')})
    cName.value = cUrl.value = cModel.value = cKey.value = ''
    dlgMsg.className = 'dlg-msg'; dlgMsg.textContent = ''
    renderCustomList()
  }
  dlgSave.onclick = async () => {
    const prevTarget = targetLang
    const nextUiLang = selUiLang.value in I18N ? selUiLang.value : 'en'
    const typedLang = customLang.value.trim()
    let nextTargetLang = selChatLang.value || targetLang
    if (typedLang) {
      const cleaned = cleanLang(typedLang)
      if (!cleaned || cleaned === 'en') {
        dlgMsg.className = 'dlg-msg err'
        dlgMsg.textContent = tr('errLang')
        return
      }
      nextTargetLang = cleaned
    }
    const keysPayload = {}
    if (clearedKeys.has('OpenRouter')) keysPayload.OpenRouter = ''
    if (keyOr.value.trim()) keysPayload.OpenRouter = keyOr.value.trim()
    if (clearedKeys.has('NVIDIA')) keysPayload.NVIDIA = ''
    if (keyNv.value.trim()) keysPayload.NVIDIA = keyNv.value.trim()
    for (const c of draftCustom) if (c.newKey) keysPayload[c.name] = c.newKey
    const builtinModels = {
      OpenRouter: modOr.value.trim() || 'openrouter/free',
      NVIDIA: modNv.value.trim() || 'qwen/qwen4-35b-a3b',
      Codex: modCdx.value.trim(),
      Antigravity: modAgy.value.trim(),
    }
    if (draftCustom.some(c => !c.model)) {
      selectPanel('models')
      dlgMsg.className = 'dlg-msg err'
      dlgMsg.textContent = tr('errModel')
      return
    }
    const custom = draftCustom.map(profile)
    const editCustom = draftCustom.some(c => c.newKey) || JSON.stringify(custom) !== JSON.stringify(previousCustom)
    const saved = providerInfo.builtinModels || providerMap
    if (builtinModels.OpenRouter === (saved.OpenRouter || 'openrouter/free')) delete builtinModels.OpenRouter
    if (builtinModels.NVIDIA === (saved.NVIDIA || 'qwen/qwen4-35b-a3b')) delete builtinModels.NVIDIA
    const efforts = {Codex: $('#effort-cdx').value, Antigravity: $('#effort-agy').value}
    for (const [name] of cliFields) {
      if (!cliEdited.has(name)) { delete builtinModels[name]; delete efforts[name] }
      else if (!builtinModels[name]) {
        dlgMsg.className = 'dlg-msg err'
        dlgMsg.textContent = tr('errModel')
        return
      }
    }
    dlgSave.disabled = $('#settings-body').inert = $('#rail').inert = true
    dlgClose.setAttribute('aria-disabled', 'true')
    dlgClose.focus()
    dlgSave.innerHTML = ICONS.spinner
    dlgMsg.className = 'dlg-msg'
    dlgMsg.textContent = tr('saving')
    let res
    try { res = await callStore({type: 'saveConfig', builtinModels, efforts, keys: keysPayload,
      ...(editCustom ? {custom, previousCustom} : {})}) }
    finally {
      dlgSave.disabled = $('#settings-body').inert = $('#rail').inert = false
      dlgClose.removeAttribute('aria-disabled')
      dlgSave.innerHTML = ICONS.save
      dlgSave.focus()
    }
    if (!res.ok || !res.providers) {
      if (res.error === 'conflict' && res.providers) providerInfo.custom = res.providers.custom
      dlgMsg.className = 'dlg-msg err'
      dlgMsg.textContent = reason(new Error(res.error || 'error'))
      return
    }
    providerInfo = res.providers
    cliEdited.clear()
    providerMap = {...res.providers.models}
    const removedActive = !Object.hasOwn(providerMap, provider.value)
    if (removedActive) on = false
    provider.rebuild()
    uiLang = nextUiLang
    targetLang = nextTargetLang
    clearedKeys.clear()
    saveAppState()
    applyI18n()
    syncSettingsFields()
    historyData = null
    selectPanel(panel)
    if (removedActive || prevTarget !== targetLang) { reset(true); tick() }
    else render()
    dlgMsg.className = 'dlg-msg'
    dlgMsg.textContent = tr('savedOk')
  }
  dlgTest.onclick = async () => {
    const activeProv = provider.value
    dlgTest.disabled = true
    dlgTest.innerHTML = ICONS.spinner
    dlgMsg.className = 'dlg-msg'
    dlgMsg.textContent = `${tr('testing')} (${activeProv})`
    const res = await callStore({type: 'testProvider', provider: activeProv, targetLang}, 55000)
    dlgTest.disabled = false
    dlgTest.innerHTML = ICONS.test
    if (res.ok) {
      dlgMsg.className = 'dlg-msg'
      dlgMsg.textContent = `${activeProv}: ${tr('testOk')} (${res.ms}ms): ${res.sample || ''}`
    } else {
      dlgMsg.className = 'dlg-msg err'
      dlgMsg.textContent = `${activeProv}: ${reason(new Error(res.error || 'error'))}`
    }
  }
  review.onchange = () => { saveAppState(); render() }
  replyEn.onchange = () => { saveAppState(); render() }
  blockSensitive.onchange = () => { saveAppState(); render() }
  function closeBar() {
    if (collapsed) return
    hideTip()
    collapsed = true
    for (const close of menus) close()
    render()
  }
  collapse.onclick = () => {
    if (!collapsed) return closeBar()
    collapsed = false
    positionBar()
    render()
    $('#actions').scrollTop = 0
  }
  collapse.onkeydown = e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    if (collapsed) collapse.click()
    const first = e.key === 'ArrowUp' ? $('#help') : power
    first.focus()
  }

  globalThis.chatStoreResult = ([id, found]) => {
    storePending.get(id)?.(found || {})
    storePending.delete(id)
  }
  globalThis.chatCacheSeed = ([lang, pairs]) => {
    const ld = cleanLang(lang)
    if (!ld || !Array.isArray(pairs)) return
    for (const [src, val] of pairs) {
      if (src && val) remember(cacheKey(ld, src), val)
    }
    if (ld !== targetLang) return
    let updated = false
    for (const row of rows.values()) {
      if (row.state !== 'ready' && row.state !== 'busy' && row.node.isConnected) {
        const cur = answer(row.node)
        if (cur?.text === row.text && restoreCached(row, cur)) updated = true
      }
    }
    if (updated) render()
  }
  async function lookupDisk(sources) {
    const dir = targetLang, found = Object.create(null)
    if (typeof globalThis.chatStore !== 'function') return found
    // Stay below the bridge limits of 200 sources and 500,000 serialized characters.
    for (let i = 0; i < sources.length && dir === targetLang;) {
      const batch = []
      let size = 0
      while (i < sources.length && batch.length < 200 && size < 430000) {
        const s = sources[i++]
        if (lookedUp.has(dir + '|' + s)) continue
        lookedUp.add(dir + '|' + s)
        batch.push(s)
        size += JSON.stringify(s).length + 1
      }
      if (!batch.length) break
      if (lookedUp.size > 8000) lookedUp.clear()
      const result = await callStore({type: 'lookup', dir, sources: batch}, 2500)
      if (result.ok === false) {
        for (const s of batch) lookedUp.delete(dir + '|' + s)
        break
      }
      Object.assign(found, result)
    }
    return found
  }

  function renderBar() {
    bar.classList.toggle('collapsed', collapsed)
    bar.dataset.on = String(on)
    collapse.setAttribute('aria-expanded', String(!collapsed))
    const cLabel = collapsed ? tr('expand') : tr('collapse')
    const state = tr(on ? 'on' : 'off')
    const busy = on && (sending || running?.epoch === generation)
    miniBusy.hidden = !busy
    const activity = tr(pendingSend?.destination ? 'switchPending' : 'translating')
    miniBusy.setAttribute('aria-label', activity)
    collapse.setAttribute('aria-label', 'ChatTranslate · ' + (busy ? activity : state) + ' · ' + cLabel)
    for (const {section, button} of extraLaunchers.values()) {
      section.lang = bar.lang
      section.dir = bar.dir
      section.dataset.on = String(on)
      button.disabled = sending
      button.ariaLabel = 'ChatTranslate · ' + (sending ? activity : state) + ' · ' + tr('expand')
    }
    if (power.getAttribute('aria-label') !== state) power.innerHTML = ICONS[on ? 'power' : 'off']
    power.setAttribute('aria-label', state)
    power.setAttribute('aria-pressed', String(on))
    provider.disabled = sending
    if (sending) for (const close of menus) close()
    view.hidden = !on
    last.hidden = !on || mode.value !== 'manual'
    const allRows = [...rows.values()].filter(r => r.kind !== 'thinking')
    view.disabled = !allRows.length
    const anyVisible = allRows.some(r => r.visible && (r.partial || r.state === 'ready' || r.state === 'queued' || r.state === 'busy'))
    const showLabel = anyVisible ? tr('showOrigAll') : tr('showAll')
    view.setAttribute('aria-label', showLabel)
    view.setAttribute('aria-pressed', String(anyVisible))
    const showIcon = anyVisible ? 'eyeOff' : 'eye'
    if (view.dataset.icon !== showIcon) { view.innerHTML = ICONS[showIcon]; view.dataset.icon = showIcon }
    restore.hidden = !draft || sending
    if (tipTarget && !tipTarget.isConnected) hideTip()
    else if (tipTarget === collapse && tip.textContent !== collapse.ariaLabel) showTip(collapse)
  }

  function render() {
    renderBar()
    refreshLayers()
  }

  function forget(row) {
    if (on && row.key && (row.state === 'queued' || row.state === 'busy')) {
      if (unfinished.size >= 128) unfinished.delete(unfinished.keys().next().value)
      unfinished.set(row.key, {text: row.text, manual: row.manual})
    }
    row.observer.disconnect()
    row.control.remove()
    row.state = 'removed'
    row.visible = false
    rows.delete(row.node)
  }

  let selTimer = null, selCopyTimer = null, selSeq = 0, selText = '', selRect = null, selResult = '', selOpener = null
  function hideSelection(restoreFocus = false) {
    if (selTimer) { clearTimeout(selTimer); selTimer = null }
    if (selCopyTimer) { clearTimeout(selCopyTimer); selCopyTimer = null }
    const wasOpen = !selPop.hidden
    selPill.hidden = true
    selPop.hidden = true
    selText = ''
    selRect = null
    selSeq++
    if (tipTarget && (selPop.contains(tipTarget) || tipTarget === selPill)) hideTip()
    if (restoreFocus && wasOpen && selOpener?.isConnected && selOpener !== selPill) selOpener.focus({preventScroll:true})
    selOpener = null
  }
  function getSelectionInfo() {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null
    const a = sel.anchorNode, f = sel.focusNode
    const elA = a?.nodeType === 1 ? a : a?.parentElement
    const elF = f?.nodeType === 1 ? f : f?.parentElement
    if (!elA || !elF) return null
    const skip = 'input,textarea,[data-chat-fa],[data-chat-translate]'
    if (host.contains(elA) || modalHost.contains(elA) || host.contains(elF) || modalHost.contains(elF)) return null
    if (elA.isContentEditable || elF.isContentEditable) return null
    if (activeBox?.querySelector(editor)?.contains(elA) || activeBox?.querySelector(editor)?.contains(elF)) return null
    if (elA.closest(skip) || elF.closest(skip)) return null
    const text = sel.toString().replace(/\r/g, '').replace(/⟦[PSEB]⟧/g, ' ').trim()
    if (text.length < 2 || text.length > 4000 || isAlreadyTarget(text, targetLang)) return null
    const rect = sel.getRangeAt(0).getBoundingClientRect()
    if (!rect.width && !rect.height) return null
    return {text, rect}
  }
  function placeSelectionBox(el, rect) {
    const w = el.offsetWidth || 32, h = el.offsetHeight || 32
    const x = Math.max(10, Math.min(innerWidth - w - 10, rect.right - w / 2))
    const above = rect.top >= h + 14
    const y = Math.max(10, Math.min(innerHeight - h - 10, above ? rect.top - h - 8 : rect.bottom + 8))
    el.style.left = Math.round(x) + 'px'
    el.style.top = Math.round(y) + 'px'
  }
  function scheduleSelectionPill() {
    if (selTimer) { clearTimeout(selTimer); selTimer = null }
    if (!on || !backdrop.hidden || !selPop.hidden) { selPill.hidden = true; return }
    selTimer = setTimeout(() => {
      selTimer = null
      const info = getSelectionInfo()
      if (!info || !on || !backdrop.hidden || !selPop.hidden) { selPill.hidden = true; return }
      selText = info.text
      selRect = info.rect
      if (!modalHost.isConnected) document.body?.append(modalHost)
      selPill.hidden = false
      placeSelectionBox(selPill, info.rect)
    }, 120)
  }
  async function translateSelection(info) {
    const picked = info || getSelectionInfo() || (selText && selRect ? {text: selText, rect: selRect} : null)
    if (!picked) return
    const req = ++selSeq
    const langNow = targetLang
    const rtl = isRtlLang(langNow)
    selOpener = document.activeElement
    selPill.hidden = true
    selResult = ''
    selCopy.disabled = true
    selCopy.innerHTML = ICONS.copy
    selTitle.textContent = tr('translating')
    selBody.lang = langNow
    selBody.dataset.rtl = String(rtl)
    selBody.dataset.err = 'false'
    selBody.textContent = tr('translating')
    if (!modalHost.isConnected) document.body?.append(modalHost)
    selPop.hidden = false
    placeSelectionBox(selPop, picked.rect)
    if (info) selClose.focus({preventScroll:true})
    try {
      let value = cache.get(cacheKey(langNow, picked.text))
      if (!value) {
        const disk = await lookupDisk([picked.text])
        if (req !== selSeq) return
        if (disk[picked.text]) {
          value = disk[picked.text]
          remember(cacheKey(langNow, picked.text), value)
        }
      }
      if (!value) {
        value = await translate(langNow, picked.text)
        if (req !== selSeq) return
        remember(cacheKey(langNow, picked.text), value)
      }
      selResult = value
      selTitle.textContent = 'ChatTranslate'
      selCopy.disabled = false
      setBidiText(selBody, value, rtl)
      placeSelectionBox(selPop, picked.rect)
    } catch (e) {
      if (req !== selSeq) return
      selTitle.textContent = 'ChatTranslate'
      selBody.lang = uiLang
      selBody.dataset.rtl = String(tr('dir') === 'rtl')
      selBody.dataset.err = 'true'
      selBody.textContent = reason(e)
      placeSelectionBox(selPop, picked.rect)
    }
  }
  selPill.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation() })
  selPill.onclick = e => { e.stopPropagation(); translateSelection() }
  selClose.onclick = () => hideSelection(true)
  selCopy.onclick = async () => {
    if (!selResult) return
    try {
      await navigator.clipboard.writeText(selResult)
      selCopy.innerHTML = ICONS.save
      selCopy.ariaLabel = tr('copied')
      if (selCopyTimer) clearTimeout(selCopyTimer)
      selCopyTimer = setTimeout(() => {
        selCopyTimer = null
        selCopy.innerHTML = ICONS.copy
        selCopy.ariaLabel = tr('copyTr')
      }, 1200)
    } catch {}
  }
  document.addEventListener('mouseup', e => {
    if (!e.composedPath().includes(modalHost) && !e.composedPath().includes(host)) scheduleSelectionPill()
  }, {passive: true, signal: events.signal})
  document.addEventListener('keyup', e => {
    if (e.shiftKey && e.key.startsWith('Arrow')) scheduleSelectionPill()
  }, {passive: true, signal: events.signal})
  window.addEventListener('keydown', e => {
    if (!backdrop.hidden) return
    if (e.key === 'Escape' && (!selPop.hidden || !selPill.hidden)) {
      e.preventDefault(); e.stopPropagation(); hideSelection(true); return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 't') {
      if (!on) return
      const info = getSelectionInfo()
      if (!info) return
      e.preventDefault()
      e.stopImmediatePropagation()
      translateSelection(info)
    }
  }, {capture: true, signal: events.signal})

  function reset(keepView = false) {
    generation++
    hideSelection()
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = null }
    if (!sending && draft?.valid && draft.el.isConnected && draft.side === paneId(draft.el) && read(draft.el) === draft.after) {
      const snapDraft = draft
      draft = null
      replace(snapDraft.el, snapDraft.before, snapDraft.widgets)
    } else {
      draft = null
    }
    sending = false
    pendingSend = null
    running = null
    status.textContent = ''
    baseline = true
    baselineCount = 0
    baselineSettleAt = Date.now()
    if (!keepView) {
      choices.clear()
      showAll = mode.value === 'auto'
    }
    for (const row of rows.values()) forget(row)
    if (!keepView) unfinished.clear()
    refreshLayers(true)
    render()
  }

  function translate(direction, text) {
    const key = cacheKey(direction, text)
    if (cache.has(key)) return Promise.resolve(cache.get(key))
    if (requests.has(key)) return requests.get(key)
    const request = new Promise((resolve, reject) => {
      const id = ++seq
      const callback = globalThis.chatResult
      const timer = setTimeout(() => callback(id, '', 'timeout'), direction === 'en' ? 115000 : 185000)
      pending.set(id, (value, error) => {
        clearTimeout(timer)
        if (error || !value) reject(new Error(error))
        else resolve(value)
      })
      globalThis.translateText(JSON.stringify([id, provider.value, direction, text]))
    }).then(value => {
      if (direction === 'en') remember(key, value)
      return value
    }).finally(() => requests.delete(key))
    requests.set(key, request)
    return request
  }

  globalThis.chatResult = (id, value, error) => {
    pending.get(id)?.(value, error)
    pending.delete(id)
  }

  function reason(e) {
    const map = {
      tokens: 'errTokens', language: 'errLang', sensitive: 'errSensitive',
      size: 'errSize', timeout: 'errTimeout', incomplete: 'errIncomplete',
      auth: 'errAuth', url: 'errUrl', model: 'errModel', conflict: 'errConflict',
    }
    if (map[e.message]) return tr(map[e.message])
    return /^HTTP \d+$/.test(e.message) ? e.message : tr('errGeneric')
  }

  power.onclick = () => {
    on = !on
    saveAppState()
    reset(true)
    tick()
  }
  view.onclick = () => {
    const allRows = [...rows.values()].filter(r => r.kind !== 'thinking')
    const revealing = !allRows.some(r => r.visible && (r.partial || r.state === 'ready' || r.state === 'queued' || r.state === 'busy'))
    showAll = mode.value === 'smart' ? false : revealing
    for (const id of [...choices.keys()]) if (!/^(?:side:[^:]+:)?thinking:/.test(id)) choices.delete(id)
    for (const r of allRows) {
      r.visible = revealing
      if (mode.value === 'smart') choices.set(r.id, revealing)
      if (revealing && (r.state === 'idle' || r.state === 'failed')) {
        r.manual = true
        r.error = ''
        r.state = 'queued'
      }
      updateButton(r)
    }
    saveView(thread)
    render()
    if (revealing) pump()
  }

  const agBody = '.text-base.leading-relaxed.select-text,.chat-markdown'
  const agSkip = 'details:not([open]),[data-testid=worked-for-collapsible],[data-chat-fa]'
  const userSkip = '[data-message-role=user],[data-testid=user-message],[data-testid=user-input-step],[data-testid=composer-editor],[data-lexical-editor=true]'
  const t3RequestCardSel = 'form[data-v2-item-type$="_request"],section[data-v2-item-type$="_request"],[data-v2-item-type$="_request"].bg-card,[data-v2-item-type="system_notice"].bg-card,[data-pending-user-input-options]'
  const qaExplicitSel = '[data-testid="interaction-takeover-card"],[data-testid*="question"],[data-testid^="ask-"],[data-testid^="ask_"],[data-testid*="-ask-"],[data-testid*="_ask_"],[data-testid*="user-input"],[data-testid*="approval"]' + (t3 ? ',' + t3RequestCardSel : '')
  const qaCandidateSel = t3
    ? '[data-slot="composer-banner-attachment"],' + qaExplicitSel
    : qaExplicitSel + ',[data-testid="turn-cards-container"] > *'
  const qaInteractiveSel = 'button,label,[role=radio],[role=option],[role=checkbox]'
  const qaChromeTidSel = '[data-testid="ask-question-shortcut-badge"],[data-testid="ask-question-collapse-button"],[data-testid="ask-question-dismiss-button"],[data-testid="ask-question-writein-mic"],[data-testid="interaction-skip-button"],[data-testid="interaction-continue-button"]'
  const qaActionRe = /^(?:send|submit|cancel|close|skip|continue|next|back|ok|yes|no|allow|deny|dismiss|copy|edit|retry|stop|approve|reject|expand|collapse|show|hide)$/i
  const qaShortcutRe = /^(?:(?:ctrl|alt|shift|cmd|meta|⌘|⌥|⇧)\s*[+-]?\s*)+[\w\d]+$/i
  const nodeMeta = new WeakMap()

  function isUiActionText(txt) {
    return qaActionRe.test(txt) || qaShortcutRe.test(txt)
  }

  function qaParts(node) {
    const picked = []
    const seen = new Set()
    const skipSel = 'pre,code,kbd,samp,svg,picture,img,video,audio,canvas,iframe,input,textarea,select,[aria-hidden=true],.sr-only,[data-chat-fa],[data-chat-source],[data-chat-translate],' + qaChromeTidSel
    const hasDirectText = el => [...el.childNodes].some(n => n.nodeType === 3 && /[a-zA-Z\u00C0-\u024F]/.test(n.data))
    const add = (el, inControl = false) => {
      if (!el || seen.has(el) || (!layers.has(el) && !el.getClientRects().length)) return
      if (el.closest(skipSel)) return
      const txt = (el.textContent || '').trim()
      if (txt.length < 2 || !/[a-zA-Z\u00C0-\u024F]/.test(txt) || hasMarkerText(el)) return
      if (inControl && isUiActionText(txt)) return
      if (picked.some(p => p.contains(el) || el.contains(p))) return
      seen.add(el)
      picked.push(el)
    }
    for (const el of node.querySelectorAll('h1,h2,h3,h4,h5,h6,legend,[role=heading],p,li')) {
      if (!el.closest(qaInteractiveSel)) add(el, false)
    }
    const ctrls = [...(node.matches(qaInteractiveSel) ? [node] : []), ...node.querySelectorAll(qaInteractiveSel)]
    for (const ctrl of ctrls) {
      if (ctrl.closest(skipSel)) continue
      // Antigravity/T3 rich options frequently render prose blocks (<p>, <li>) inside <label> or <button>.
      const proseInside = [...ctrl.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6')].filter(c =>
        !c.closest(skipSel) && !ctrl.contains(c.parentElement.closest('p,li,h1,h2,h3,h4,h5,h6')))
      if (proseInside.length) { proseInside.forEach(p => add(p, true)); continue }
      const leaves = [...ctrl.querySelectorAll('span,div')].filter(c =>
        !c.closest(skipSel) && (c.textContent || '').trim().length >= 2 &&
        (hasDirectText(c) || !c.querySelector(':is(span,div,p,button,label):not([data-chat-source]):not([data-chat-fa])')))
      if (leaves.length) leaves.forEach(leaf => add(leaf, true))
      else add(ctrl, true)
    }
    for (const inp of node.querySelectorAll('input[placeholder],textarea[placeholder]')) {
      if (seen.has(inp) || (!layers.has(inp) && !inp.getClientRects().length) || inp.closest('[aria-hidden=true],.sr-only,[data-chat-fa],[data-chat-translate]')) continue
      // Only translate static prose placeholders; never read user-typed input values or secret/reference examples.
      const ph = (inp.dataset.chatPhOrig ?? inp.getAttribute('placeholder') ?? '').trim()
      if (!/[a-zA-Z\u00C0-\u024F]{2,}\s+[a-zA-Z\u00C0-\u024F]{2,}/.test(ph) || /⟦[PSEB]⟧/.test(ph)) continue
      if (/(?:^op:\/\/|https?:\/\/|(?:password|api[_-]?key|token|secret)['"]?\s*[:=]\s*\S|(?:sk-|nvapi-|gsk_|gh[pousr]_|AIza|Bearer\s))/i.test(ph)) continue
      seen.add(inp)
      picked.push(inp)
    }
    if (!picked.length && node.matches(qaExplicitSel)) {
      for (const el of node.querySelectorAll('div,span')) {
        if (!el.closest(skipSel) && (hasDirectText(el) || !el.querySelector(':is(div,p,h1,h2,h3,h4,button,label):not([data-chat-source]):not([data-chat-fa])'))) add(el, false)
      }
    }
    return picked
  }

  function isQaCard(el) {
    if (!el || (!rows.has(el) && !el.getClientRects().length) || host.contains(el) || modalHost.contains(el)) return false
    if (el.closest(userSkip + ',[data-chat-fa],[data-chat-translate],details:not([open]),[data-testid=worked-for-collapsible],' + qaChromeTidSel)) return false
    if (!t3 && isAntigravityWorkedFor(el)) return false
    if (rows.get(el)?.kind === 'qa') return true
    const hasPrompt = !!el.querySelector('h1,h2,h3,h4,h5,h6,legend,[role=heading],p,.chat-markdown')
    const hasChoice = [...(el.matches(qaInteractiveSel) ? [el] : []), ...el.querySelectorAll(qaInteractiveSel)].some(ctrl => {
      if (ctrl.closest(qaChromeTidSel)) return false
      const txt = (ctrl.textContent || '').trim()
      return txt.length >= 2 && /[a-zA-Z\u00C0-\u024F]/.test(txt) && !isUiActionText(txt)
    })
    return el.matches(qaExplicitSel) ? (hasPrompt || hasChoice) : (hasPrompt && hasChoice)
  }

  // Antigravity mounts expanded "Worked for ..." thoughts as a sibling div inside the toggle's .relative wrapper, not as children of the toggle button.
  const isAntigravityWorkedFor = el => {
    if (!el) return false
    if (el.closest('[data-testid="worked-for-collapsible"]')) return true
    for (let cur = el; cur && cur !== document.body; cur = cur.parentElement) {
      if (cur.previousElementSibling?.matches('[data-testid="worked-for-collapsible"]')) return true
      const p = cur.parentElement
      const first = p?.classList.contains('relative') ? p.firstElementChild : null
      if (first && first !== cur && (first.matches('[data-testid="worked-for-collapsible"]') ||
          first.querySelector(':scope > [data-testid="worked-for-collapsible"]'))) return true
    }
    return false
  }

  const thinkExplicitSel = '[data-testid*="thought"],[data-testid*="thinking"],[data-testid*="reasoning"]'
  const isThinkingEl = el => {
    if (!el) return false
    if (el.closest(thinkExplicitSel)) return true
    if (t3) {
      // Dm(kind="text") is rendered solely by T3 Code's reasoning block (including grouped Thought expansions without data-v2-item-type).
      if (el.closest('[data-v2-item-type="reasoning"],[class*="group/live-work"],div.cursor-auto.ms-7.max-h-96.overflow-auto')) return true
      const row = el.closest('[class*="group/timeline-row"],[data-work-entry-id]')
      if (row && !el.closest(reply)) {
        if (el.closest('.text-secondary-label,[class*="line-clamp"],.truncate')) return true
        if (/^(?:Thought|Thinking)\b/i.test(row.querySelector('p')?.textContent?.trim() || '')) return true
      }
      return false
    }
    return !!(isAntigravityWorkedFor(el) || (el.closest('details[open]') && el.closest(reply)))
  }

  function messages() {
    const scope = activeBox?.closest('[data-chat-column]') || (!t3 && document.querySelector('[data-testid="conversation-view"]')) || document
    const paneSelector = '[data-chat-column],[data-side-chat-pane],[data-testid="thread-subagents-panel"]'
    const roots = t3 && document.querySelector('[data-chat-column]')
      ? [...document.querySelectorAll(paneSelector)].filter(p => !p.closest(inactive) && !p.parentElement?.closest(paneSelector))
      : [scope]
    const select = selector => roots.length === 1 ? roots[0].querySelectorAll(selector) :
      roots.flatMap(root => [...root.querySelectorAll(selector)])
    const nodes = []
    const added = new Set()
    const hasAddedAncestor = el => {
      for (let p = el.parentElement; p && p !== scope; p = p.parentElement) if (added.has(p)) return true
      return false
    }
    const push = (el, kind, compact = false) => {
      if (!el || added.has(el) || el.hasAttribute('data-chat-fa') || hasAddedAncestor(el)) return
      if (t3 && el.closest(inactive)) return
      if (!rows.has(el) && !el.getClientRects().length) return
      if (host.contains(el) || modalHost.contains(el)) return
      added.add(el)
      nodeMeta.set(el, {kind, compact})
      nodes.push(el)
    }
    for (const container of select(reply)) {
      if (!rows.has(container) && !container.getClientRects().length) continue
      const steps = t3 ? [] : [...container.querySelectorAll('[data-step-index]')]
      if (steps.length) {
        for (const step of steps) {
          for (const body of step.querySelectorAll('.text-base.leading-relaxed.select-text')) {
            if (body.closest('[data-step-index]') === step && (rows.has(body) || body.getClientRects().length) && !body.closest(agSkip)) {
              if (isAntigravityWorkedFor(body)) {
                if (thinkMode !== 'off') push(body, 'thinking')
              } else {
                push(body, 'reply')
              }
            }
          }
        }
      } else if (t3 || [...container.querySelectorAll(agBody)].some(b => (rows.has(b) || b.getClientRects().length) && !b.closest(agSkip) && !isAntigravityWorkedFor(b))) {
        if (paneId(container) && isThinkingEl(container)) {
          if (thinkMode !== 'off') push(container, 'thinking')
        } else push(container, paneId(container) ? 'side' : 'reply')
      }
    }
    // Interactive model Q&A, question, and approval cards (in chat column or attached above composer).
    const qaRoots = new Set()
    for (const el of select(qaCandidateSel)) qaRoots.add(el)
    const composerHost = activeBox?.closest('[data-slot="composer-shell"]') || activeBox?.parentElement
    if (composerHost && composerHost !== scope) for (const el of composerHost.querySelectorAll(qaCandidateSel)) qaRoots.add(el)
    if (activeBox) for (const el of activeBox.querySelectorAll(qaCandidateSel)) qaRoots.add(el)
    for (const el of qaRoots) {
      if (!isQaCard(el)) continue
      if (el.closest(reply) && !el.closest('[data-testid="turn-cards-container"]') && !el.matches(qaExplicitSel)) continue
      push(el, 'qa')
    }
    // Subagent outputs, delegated task summaries, expanded plan/artifact markdown, and optional thinking blocks.
    if (t3) {
      for (const row of document.querySelectorAll('[data-subagent-panel-row]')) {
        if (row.querySelector(panelText)) push(row, 'subagent', true)
      }
      // Native child work uses plain paragraphs and step text, alongside separate tool inputs.
      for (const prompt of document.querySelectorAll('[role=dialog] section[aria-label] > h3 + p.whitespace-pre-wrap.break-words')) {
        push(prompt, 'subagent', true)
        for (const step of prompt.parentElement.querySelectorAll(':scope > ol.list-none > li > pre.whitespace-pre-wrap.break-words')) {
          const thinking = /\b(thought|thinking|reasoning)\b/i.test(step.parentElement.querySelector('span')?.textContent)
          if (!thinking || thinkMode !== 'off') push(step, thinking ? 'thinking' : 'subagent', true)
        }
      }
      for (const md of select('.chat-markdown')) {
        if (added.has(md) || hasAddedAncestor(md)) continue
        if (md.closest(reply + ',' + userSkip + ',details:not([open]),[data-chat-fa],[data-chat-translate]')) continue
        if (md.parentElement?.closest('.chat-markdown')) continue
        if (!rows.has(md) && (!md.getClientRects().length || (!paneId(md) && (md.textContent || '').trim().length < 16))) continue
        if (isThinkingEl(md)) {
          if (thinkMode !== 'off') push(md, 'thinking')
          continue
        }
        const compact = !!md.closest('.truncate') && !md.querySelector('p,li,h1,h2,h3,h4,h5,h6')
        push(md, 'subagent', compact)
      }
    } else {
      for (const el of scope.querySelectorAll('[data-testid*="subagent"],[data-testid="turn-cards-container"] > *,details[open] .chat-markdown,details[open] .text-base.leading-relaxed.select-text,[data-testid="overview-panel-host"] .chat-markdown')) {
        if (added.has(el) || hasAddedAncestor(el)) continue
        if (el.closest(userSkip + ',' + agSkip)) continue
        if (!rows.has(el) && (!el.getClientRects().length || (el.textContent || '').trim().length < 20)) continue
        if (isThinkingEl(el)) {
          if (thinkMode !== 'off') push(el, 'thinking')
          continue
        }
        push(el, 'subagent')
      }
      if (thinkMode !== 'off') {
        for (const th of scope.querySelectorAll('[data-testid="worked-for-collapsible"]:not(button),' + thinkExplicitSel)) {
          if (added.has(th) || hasAddedAncestor(th)) continue
          if (th.closest(userSkip + ',details:not([open]),[data-chat-fa],[data-chat-translate]')) continue
          if (!rows.has(th) && (!th.getClientRects().length || (th.textContent || '').trim().length < 16)) continue
          push(th, 'thinking')
        }
        for (const body of scope.querySelectorAll(agBody)) {
          if (added.has(body) || hasAddedAncestor(body)) continue
          if (body.closest(userSkip + ',' + agSkip) || !isAntigravityWorkedFor(body)) continue
          if (!rows.has(body) && (!body.getClientRects().length || (body.textContent || '').trim().length < 16)) continue
          push(body, 'thinking')
        }
      }
    }
    return nodes
  }

  const nonProseRe = /(?:https?|file|command|vscode|t3code):\S+|(?:[A-Za-z]:[\\/]|(?<!\w)\.{0,2}\/)[\w./\\-]+|[\w.-]+\.(?:py|js|ts|json|php|tsx|md|css|html|ps1|sh|exe|bat|cmd|png|jpe?g|gif|webp|svg|pdf)\b|\b\d+(?:[.,:/-]\d+)*\s*(?:ms|ns|us|µs|s|sec|px|em|rem|vh|vw|pt|dpi|hz|khz|mhz|ghz|b|kb|mb|gb|tb|kib|mib|gib|bps|kbps|mbps|gbps|fps|ml|mg|g|kg|mm|cm|m|km)\b|\bv\d+(?:\.\d+)+(?:-[A-Za-z0-9._-]+)?\b|\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,64}\b/gi
  const properParticle = new Set(['de','la','le','du','da','di','el','al','van','von','der','des','del','et','vs'])

  function stripNonProse(text) {
    return text
      .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`/g, ' ')
      // Keep relative paths intact, matching RELATIVE_PATH in translate.py.
      .replace(/(?<![\w./-])(?:(?<=⟦S⟧)|(?=[a-z/]*(?:[0-9_-]|\.[a-z0-9_]))|(?=[a-z]+\/[a-z]+\/))[a-z0-9_][a-z0-9_.-]*(?:\/\.?[a-z0-9_][a-z0-9_.-]*)+(?<!\.)/gi, ' ')
      .replace(nonProseRe, ' ')
      .replace(/⟦[PSEB]⟧|«[^»]+»/g, ' ')
  }

  function hasTranslatableProse(text) {
    const plain = stripNonProse(text)
    enStop.lastIndex = 0
    if (enStop.test(plain)) return true
    const words = plain.match(/[a-zA-Z]{2,}/g) || []
    return words.some(w => w === w.toLowerCase() && !properParticle.has(w))
  }

  function isInvariantPassthrough(src, dst) {
    const sWords = stripNonProse(src).match(/[a-zA-Z]{2,}/g) || []
    const dWords = stripNonProse(dst).match(/[a-zA-Z]{2,}/g) || []
    return sWords.length === dWords.length && sWords.every((w, i) => w === dWords[i]) && !hasTranslatableProse(src)
  }

  function isSpanishText(clean) {
    const esStops = (clean.match(esStop) || []).length
    if (!esStops) return false
    const enStops = (clean.match(enStop) || []).length
    const score = esStops + (esAccent.test(clean) ? 1 : 0)
    return score >= 2 && score > enStops
  }

  function isAlreadyTarget(text, langCode = targetLang) {
    const clean = stripNonProse(text)
    if (langCode === 'fa') {
      const en = (clean.match(/[a-zA-Z]/g) || []).length
      if (!en) return true
      const fa = (clean.match(faGlobal) || []).length
      if (fa < 4) return false
      const faWords = (clean.match(faWordGlobal) || []).length
      const enWords = (clean.match(/[a-zA-Z]{2,}/g) || []).length
      return fa >= en || enWords < 2 || faWords >= enWords
    }
    if (langCode === 'zh') {
      const en = (clean.match(/[a-zA-Z]/g) || []).length
      if (!en) return true
      const zh = (clean.match(/[\u4e00-\u9fff]/g) || []).length
      const enWords = (clean.match(/[a-zA-Z]{2,}/g) || []).length
      return zh >= 2 && (zh * 2 >= en || enWords < 2)
    }
    if (langCode === 'es') {
      if (!/[a-zA-Z]{2,}/.test(clean)) return true
      return isSpanishText(clean)
    }
    return !/[a-zA-Z]/.test(clean)
  }

  function needsEnTranslation(text) {
    const clean = stripNonProse(text)
    if (faRe.test(clean) || zhRe.test(clean)) return true
    if (isSpanishText(clean)) return true
    // For custom target languages: any non-ASCII Unicode letter triggers translation (ignores English —/’/“/… typography).
    if (!['fa', 'zh', 'es'].includes(targetLang)) {
      if (/(?=[^\x00-\x7f])\p{L}/u.test(clean)) return true
      // For Latin-script custom targets (French, German, Turkish, Portuguese, etc.), translate non-English prose.
      if (!isRtlLang(targetLang) && !nonLatinLangRe.test(targetLang)) {
        const words = (clean.match(/[A-Za-z]{2,}/g) || []).length
        const enHits = (clean.match(enStop) || []).length
        if (words >= 3 && enHits < Math.max(2, Math.floor(words * 0.35))) return true
      }
    }
    return false
  }

  function hasMarkerText(el) {
    if (!/⟦[PSEB]⟧/.test(el.textContent)) return false
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    while (w.nextNode()) {
      if (/⟦[PSEB]⟧/.test(w.currentNode.data) && !el.contains(w.currentNode.parentElement.closest(special))) return true
    }
    return false
  }

  function proseParts(node) {
    const meta = nodeMeta.get(node)
    if (t3 && node.matches('[data-subagent-panel-row]')) {
      return [...node.querySelectorAll(panelText)].filter(el => !el.closest('[data-chat-fa],[data-subagent-action]') &&
        el.textContent.trim() && !hasMarkerText(el))
    }
    if (meta?.kind === 'qa') return qaParts(node)
    const bodySel = t3 ? '.chat-markdown' : agBody
    const markdown = node.matches(bodySel) ? null : node.querySelector(bodySel)
    const skipInner = special + ',[data-chat-fa],details:not([open])' + (meta?.kind === 'thinking' ? '' : ',[data-testid=worked-for-collapsible]') + (meta?.kind === 'reply' || meta?.kind === 'side' ? ',[data-testid=turn-cards-container]' : '')
    const blocked = el => {
      const hit = el.closest(skipInner)
      if (hit && !hit.contains(node)) return true
      return t3 ? meta?.kind === 'side' && isThinkingEl(el) : meta?.kind !== 'thinking' && isAntigravityWorkedFor(el)
    }
    const parts = Array.from(node.querySelectorAll(prose)).filter(el =>
      (!markdown || el.closest(bodySel)) && (layers.has(el) || el.getClientRects().length) &&
      !blocked(el) &&
      !node.contains(el.parentElement.closest(prose)) && el.textContent.trim() && !hasMarkerText(el))
    if (!parts.length && meta?.kind === 'side' && markdown && !markdown.childElementCount &&
        markdown.textContent.trim() && !blocked(markdown) && !hasMarkerText(markdown)) return [markdown]
    if (parts.length || (meta?.kind !== 'subagent' && meta?.kind !== 'thinking')) return parts
    // Subagent rows and inline .chat-markdown spans sometimes render text directly without <p> children.
    if (node.matches('.chat-markdown,p,pre,span')) {
      return node.textContent.trim() && !hasMarkerText(node) ? [node] : []
    }
    const leaves = Array.from(node.querySelectorAll('div,span')).filter(el =>
      (layers.has(el) || el.getClientRects().length) && !blocked(el) && !el.closest('[data-chat-source]') &&
      !el.querySelector(':is(div,p,li,h1,h2,h3,h4,button,input,svg):not([data-chat-source]):not([data-chat-fa])') &&
      el.textContent.trim().length >= 8 && !hasMarkerText(el))
    return leaves.length ? leaves : (node.textContent.trim() && !hasMarkerText(node) ? [node] : [])
  }

  function answer(node) {
    const blocks = proseParts(node).map(encode).filter(b => !isAlreadyTarget(b.text, targetLang))
    if (!blocks.length) return null
    return {node, blocks, text: blocks.map(b => b.text).join('\n⟦P⟧\n')}
  }

  // Only marker positions come back from the translator. Markup comes from the original message.
  function encode(el) {
    if (el.matches('input,textarea')) {
      const text = (el.dataset.chatPhOrig ?? el.getAttribute('placeholder') ?? '').trim()
      return {el, placeholder: true, runs: [], anchors: [], text}
    }
    const runs = [], anchors = [[el, 'afterbegin']]
    let position = 0
    function marker(type, node) {
      anchors[++position] = [node, type === 'S' ? 'afterbegin' : 'afterend']
      return '⟦' + type + '⟧'
    }
    function walk(node) {
      if (node.nodeType === 3) {
        if (node.data.trim()) (runs[position] ??= []).push(node)
        return node.data
      }
      if (node.nodeType !== 1 || node.hasAttribute('data-chat-fa')) return ''
      if (node !== el && !node.hasAttribute('data-chat-source')) {
        // T3 adds a decorative favicon that isn't in the background reader's Markdown.
        if (t3 && node.matches('span[aria-hidden="true"]') && node.closest('a[href]') &&
            !node.textContent.trim() && node.querySelector('img,svg')) return ''
        if (node.matches(special) || !node.matches('a,strong,b,em,i,s,del,mark,ol,ul,li,p,blockquote,span,div,u,small,sub,sup') ||
            node.matches('a') && (/^(?:command|file|vscode|t3code):/i.test(node.protocol) || /^(?:https?:\/\/|www\.|[/@])/.test(node.textContent.trim()) ||
              !!node.hostname && node.textContent.trim().toLowerCase() === node.hostname.toLowerCase())) {
          return marker('B', node)
        }
        if (!node.matches('span,div')) return marker('S', node) + Array.from(node.childNodes, walk).join('') + marker('E', node)
      }
      return Array.from(node.childNodes, walk).join('')
    }
    const text = walk(el).trim()
    return {el, runs, anchors, text}
  }

  function setBidiText(el, text, isRtl) {
    if (!isRtl) { el.textContent = text; return }
    bidiToken.lastIndex = 0
    if (!bidiToken.test(text)) { el.textContent = text; return }
    bidiToken.lastIndex = 0
    const frag = document.createDocumentFragment()
    let lastIdx = 0, m
    while ((m = bidiToken.exec(text))) {
      if (m.index > lastIdx) frag.append(document.createTextNode(text.slice(lastIdx, m.index)))
      const bdi = document.createElement('bdi')
      bdi.dir = 'ltr'
      bdi.textContent = m[0]
      frag.append(bdi)
      lastIdx = m.index + m[0].length
    }
    if (lastIdx < text.length) frag.append(document.createTextNode(text.slice(lastIdx)))
    el.replaceChildren(frag)
  }

  function makeLayer({el, runs, anchors, text, placeholder}, value) {
    if (placeholder) {
      const out = value.replace(/⟦[SEB]⟧/g, '').trim()
      if (!out) throw new Error('tokens')
      return [{placeholder: out}]
    }
    const marks = s => (s.match(/⟦[SEB]⟧/g) || []).join('')
    if (!value.replace(/⟦[SEB]⟧/g, '').trim() || marks(text) !== marks(value)) throw new Error('tokens')
    const isRtl = isRtlLang(targetLang)
    const items = []
    const chunks = value.split(/⟦[SEB]⟧/)
    const openPunct = /^[\s.,،؛:؟!)\]»"'。，；：！？]/
    const closePunct = /[\s(\[«"'（【]$/
    const inlineForce = el.childElementCount > 0 || !!el.closest('button,label,a,[role=button],[role=radio],[role=option],[role=checkbox]')
    chunks.forEach((chunk, i) => {
      const nodes = runs[i]
      if (!nodes && !chunk.trim()) return
      const inline = inlineForce
      if (!chunk.trim()) {
        if (inline && nodes) items.push({layer: null, nodes, anchor: null})
        return
      }
      const layer = document.createElement(inline ? 'span' : el.localName)
      if (!inline) {
        layer.className = el.className
        layer.dir = isRtl ? 'rtl' : 'ltr'
      }
      layer.dataset.chatFa = ''
      if (isRtl) layer.dataset.chatRtl = '1'
      layer.lang = targetLang
      const trimmed = chunk.trim()
      let out = trimmed
      if (inline) {
        let lead = nodes ? nodes[0].data.match(/^\s*/)[0] : ''
        let trail = nodes ? nodes.at(-1).data.match(/\s*$/)[0] : ''
        if (!lead && i > 0 && !openPunct.test(trimmed)) lead = ' '
        if (!trail && i < chunks.length - 1 && !closePunct.test(trimmed)) trail = ' '
        out = lead + trimmed + trail
      }
      setBidiText(layer, out, isRtl)
      items.push({layer, nodes: inline ? nodes : null, anchor: !nodes && anchors[i]})
    })
    return items
  }

  function syncContainers(rowNode) {
    if (!rowNode?.isConnected) return
    for (const c of rowNode.querySelectorAll('ul,ol,table,blockquote')) {
      const hasRtlFa = !!c.querySelector('[data-chat-fa][data-chat-rtl="1"]')
      if (hasRtlFa && c.dataset.chatRtlContainer === undefined) {
        c.dataset.chatRtlContainer = c.getAttribute('dir') || ''
        c.dir = 'rtl'
      } else if (!hasRtlFa && c.dataset.chatRtlContainer !== undefined) {
        const prevDir = c.dataset.chatRtlContainer
        if (prevDir) c.setAttribute('dir', prevDir)
        else c.removeAttribute('dir')
        delete c.dataset.chatRtlContainer
      }
    }
  }

  function refreshLayers(clear = false) {
    const touchedRows = new Set()
    for (const [el, entry] of layers) {
      if (entry.row?.node) touchedRows.add(entry.row.node)
      const stale = clear || entry.row.state === 'removed' || !el.isConnected || el.innerHTML !== entry.html
      const show = !stale && on && entry.row.visible
      const isRtl = entry.rtl
      if (show && isRtl && entry.items.some(it => it.nodes || it.anchor) && el.dataset.chatDir === undefined) {
        el.dataset.chatDir = el.getAttribute('dir') || ''
        el.dataset.chatRtl = '1'
        el.dataset.chatAlign = el.style.textAlign || ''
        el.dataset.chatLs = el.style.letterSpacing || ''
        el.dataset.chatLh = el.style.lineHeight || ''
        el.dir = 'rtl'
        el.style.setProperty('direction', 'rtl', 'important')
        el.style.setProperty('unicode-bidi', 'isolate', 'important')
        if (!el.closest('button,label,a,[role=button],[role=radio],[role=option],[role=checkbox]')) {
          el.style.setProperty('text-align', 'right', 'important')
        }
        el.style.letterSpacing = '0'
        el.style.lineHeight = /^H[1-6]$/.test(el.tagName) ? '1.4' : '1.75'
        for (const child of el.querySelectorAll('pre,code,kbd,samp,a,[data-mention],.katex,.mermaid,math,mjx-container')) {
          if (child.hasAttribute('data-chat-fa') || child.hasAttribute('data-chat-bidi')) continue
          child.dataset.chatBidi = '1'
          child.dataset.chatBidiDir = child.getAttribute('dir') || ''
          child.dataset.chatBidiStyle = child.style.unicodeBidi || ''
          child.style.unicodeBidi = 'isolate'
          const forceLtr = child.matches('pre,code,kbd,samp,[data-mention],.katex,.mermaid,math,mjx-container') ||
            (child.matches('a') && (/^(?:https?:\/\/|www\.|[/@]|[A-Za-z]:[\\/])/.test(child.textContent.trim()) ||
              !!child.hostname && child.textContent.trim().toLowerCase() === child.hostname.toLowerCase()))
          if (forceLtr && !child.getAttribute('dir')) child.dir = 'ltr'
          if (child.matches('pre')) {
            child.dataset.chatBidiAlign = child.style.textAlign || ''
            child.dataset.chatBidiLh = child.style.lineHeight || ''
            child.style.textAlign = 'left'
            child.style.lineHeight = 'normal'
          }
        }
      } else if (show && !isRtl && entry.items.some(it => it.nodes || it.anchor) && el.dataset.chatDir === undefined) {
        el.dataset.chatDir = el.getAttribute('dir') || ''
        el.dataset.chatRtl = '0'
        el.dataset.chatAlign = el.style.textAlign || ''
        el.dir = 'ltr'
        el.style.setProperty('direction', 'ltr', 'important')
        el.style.setProperty('unicode-bidi', 'isolate', 'important')
        if (!el.closest('button,label,a,[role=button],[role=radio],[role=option],[role=checkbox]')) {
          el.style.setProperty('text-align', 'left', 'important')
        }
      }
      for (const item of entry.items) {
        if (item.placeholder !== undefined) {
          if (show) {
            if (el.dataset.chatPhOrig === undefined) el.dataset.chatPhOrig = el.getAttribute('placeholder') || ''
            if (el.placeholder !== item.placeholder) el.placeholder = item.placeholder
          }
          continue
        }
        const {layer, nodes} = item
        if (!show) {
          layer?.remove()
          for (const wrap of item.wraps || []) wrap.replaceWith(...wrap.childNodes)
          item.wraps = null
        } else if (layer ? !layer.isConnected : !item.wraps) {
          if (layer) owned.add(layer)
          if (item.anchor && layer) {
            const [node, where] = item.anchor
            node.insertAdjacentElement(where, layer)
          } else if (nodes) {
            item.wraps = nodes.map(node => {
              const wrap = document.createElement('span')
              wrap.dataset.chatSource = ''
              wrap.style.setProperty('display', 'none', 'important')
              owned.add(wrap)
              node.replaceWith(wrap)
              wrap.append(node)
              return wrap
            })
            if (layer) {
              const anchorWrap = item.wraps.find(w => getComputedStyle(w.parentElement).whiteSpace !== 'nowrap') || item.wraps[0]
              if (getComputedStyle(anchorWrap.parentElement).whiteSpace === 'nowrap') layer.style.whiteSpace = 'normal'
              anchorWrap.after(layer)
            }
          } else if (layer) {
            el.dataset.chatDisplay = entry.display
            el.dataset.chatPriority = entry.priority
            el.style.setProperty('display', 'none', 'important')
            el.after(layer)
          }
        }
      }
      if (!show) restoreEnglish(el)
      if (stale) layers.delete(el)
    }
    for (const node of touchedRows) syncContainers(node)
    for (const [el, entry] of layers) {
      if (touchedRows.has(entry.row?.node) && el.isConnected) entry.html = el.innerHTML
    }
  }

  function updateButton(row) {
    const labels = {
      idle: tr('rowIdle'),
      queued: tr('rowQueued'),
      busy: tr('rowBusy'),
      failed: tr('rowFailed'),
      ready: row.visible ? tr('rowShowOrig') : tr('rowShowTr'),
    }
    const label = labels[row.state]
    const iconKey = row.state === 'queued' ? 'clock' : row.state === 'busy' ? 'spinner' : row.state === 'failed' ? 'retry' : 'translate'
    if (row.iconKey !== iconKey) {
      row.button.innerHTML = ICONS[iconKey]
      row.iconKey = iconKey
    }
    row.button.dataset.state = row.state
    row.button.setAttribute('aria-pressed', String(row.state === 'ready' && row.visible))
    row.button.lang = uiLang
    row.button.dir = tr('dir')
    row.button.disabled = row.state === 'busy'
    row.button.setAttribute('aria-label', row.error ? `${row.error} — ${label}` : label)
  }

  function toggle(row) {
    if (!on || row.state === 'removed' || !row.node.isConnected) return
    row.visible = row.state !== 'ready' || !row.visible
    choices.set(row.id, row.visible)
    saveView(thread)
    if (row.state === 'ready') {
      updateButton(row)
      render()
    } else {
      const current = answer(row.node)
      if (current?.text === row.text && restoreCached(row, current)) {
        render()
        return
      }
      row.manual = true
      if (row.state !== 'busy') {
        row.error = ''
        row.state = 'queued'
        updateButton(row)
        pump()
      }
    }
  }

  function addRow(message, fresh, id) {
    const {node, text} = message
    const key = thread + '|' + id
    const saved = unfinished.get(key)
    unfinished.delete(key)
    const resume = saved && saved.text === text
    const control = document.createElement('div')
    control.dataset.chatTranslate = ''
    control.style.cssText = 'display:inline-flex;align-self:flex-start;margin-top:6px'
    owned.add(control)
    const shadow = control.attachShadow({mode: 'closed'})
    shadow.innerHTML = `<style>
      button{position:relative;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;cursor:pointer;border:1px solid ${theme.chipBorder};border-radius:50%;background:linear-gradient(145deg,#ffffff10,transparent 70%),${theme.chipBg};color:${theme.muted};transition:background-color 140ms ease,border-color 140ms ease,color 140ms ease,transform 100ms ease}
      button svg{width:16px;height:16px;flex:none;pointer-events:none}
      @keyframes ct-spin{to{transform:rotate(360deg)}}
      button svg.spin{animation:ct-spin 900ms linear infinite}
      @media (prefers-reduced-motion:reduce){button,button svg.spin{transition:none!important;animation:none!important;transform:none!important}}
      button[data-state=ready]{color:${theme.chipFg}}
      button[data-state=ready][aria-pressed=false]::after{content:'';position:absolute;top:4px;inset-inline-end:4px;width:5px;height:5px;border-radius:9999px;background:${theme.onBg}}
      button[aria-pressed=true]{background:${theme.menuSelBg};border-color:${theme.onBg};color:${theme.fg}}
      button[data-state=failed]{color:${theme.danger}}
      @media (hover:hover){button:not(:disabled):hover{background:${theme.chipHover};border-color:${theme.chipBorder};color:${theme.fg}}button[aria-pressed=true]:not(:disabled):hover{background:${theme.menuSelBg};border-color:${theme.fg}}button[data-state=failed]:not(:disabled):hover{border-color:${theme.danger};color:${theme.danger}}}
      button:not(:disabled):active{transform:scale(.96)}
      button:focus-visible{outline:2px solid ${theme.focus};outline-offset:2px}
      button:disabled{opacity:.7;cursor:progress}
    </style><button type="button" aria-pressed="false"></button>`
    tooltips(shadow)
    const button = shadow.querySelector('button')
    const meta = nodeMeta.get(node)
    const isQa = meta?.kind === 'qa'
    const isThinking = meta?.kind === 'thinking'
    const isCompact = !!meta?.compact
    const manual = !!(resume && saved.manual)
    const defaultVisible = isThinking ? (thinkMode === 'auto') : isQa ? (mode.value !== 'manual') : mode.value === 'smart' ? false : showAll
    const autoQueue = isThinking ? (thinkMode === 'auto') : (!isCompact && (isQa || fresh || resume) && mode.value !== 'manual')
    const row = {
      node, id, key, text, button, control, fresh, manual, kind: meta?.kind || 'reply',
      changed: Date.now(),
      visible: choices.get(id) ?? defaultVisible,
      state: manual || autoQueue ? 'queued' : 'idle',
    }
    rows.set(node, row)
    button.onclick = e => { e.stopPropagation(); toggle(row) }
    const outerBtn = node.closest('button')
    if (node.matches('[data-subagent-panel-row]')) {
      control.style.cssText = 'display:inline-flex;align-self:center;flex:none;margin-inline-end:4px'
      node.prepend(control)
    } else if (outerBtn) outerBtn.after(control)
    else if (node.matches('span,p,pre,[role=radiogroup]')) node.after(control)
    else node.append(control)
    row.observer = new MutationObserver(records => {
      const external = records.some(rec => {
        if (rec.type === 'childList') {
          return [...rec.addedNodes, ...rec.removedNodes].some(n =>
            !owned.has(n) && !(n.nodeType === 1 && (n.hasAttribute('data-chat-fa') || n.hasAttribute('data-chat-source') || n.hasAttribute('data-chat-translate'))))
        }
        return !owned.has(rec.target) && !(rec.target.nodeType === 1 && rec.target.closest?.('[data-chat-fa],[data-chat-source],[data-chat-translate]'))
      })
      if (external) row.changedDOM = true
    })
    row.observer.observe(node, {subtree: true, characterData: true, childList: true})
    updateButton(row)
    return row
  }

  function sections(text) {
    const pieces = []
    // Only split cached sentence prefixes on oversized >5500-char blocks so partial prefixes never fragment normal paragraphs.
    if (text.length > 5500) {
      while (!cache.has(cacheKey(targetLang, text))) {
        const ends = [...text.slice(0, 5501).matchAll(/[.?!]\s+/g)]
        const end = ends.findLast(m => cache.has(cacheKey(targetLang, text.slice(0, m.index + 1))))
        if (!end) break
        pieces.push(text.slice(0, end.index + 1))
        text = text.slice(end.index + 1).trimStart()
      }
    }
    while (text.length > 5500) {
      const sample = text.slice(0, 5500)
      const sentence = [...sample.matchAll(/[.?!]\s+/g)].at(-1)
      const end = sentence && sentence.index > 1800 ? sentence.index + 1 : sample.lastIndexOf(' ')
      if (end < 1) return text.length <= 10000 ? [...pieces, text] : []
      pieces.push(text.slice(0, end))
      text = text.slice(end).trimStart()
    }
    return [...pieces, text]
  }

  function cachedValues(message, local = new Map(), partial = false) {
    const values = []
    for (const block of message.blocks) {
      const pieces = sections(block.text).map(s => local.get(s) ?? cache.get(cacheKey(targetLang, s)))
      if (!pieces.length || pieces.includes(undefined)) {
        if (!partial) return null
        values.push(null)
      } else values.push(pieces.join(' '))
    }
    return values
  }

  function installLayers(row, current, values) {
    // A disk hit can finish while the provider request is in flight. Keep the first layer's original nodes.
    if (row.state === 'ready') return
    if (!values) throw new Error('incomplete')
    // Keep an installed paragraph's original nodes when a retry supplies its missing siblings.
    const translated = current.blocks.map((block, i) =>
      values[i] === null || layers.get(block.el)?.row === row ? null : makeLayer(block, values[i]))
    const isRtl = isRtlLang(targetLang)
    current.blocks.forEach(({el}, i) => {
      if (!translated[i]) return
      layers.set(el, {
        row, rtl: isRtl, items: translated[i], html: el.innerHTML,
        display: el.style.display, priority: el.style.getPropertyPriority('display'),
      })
    })
    row.partial = values.includes(null)
    if (row.partial) return
    row.error = ''
    row.state = 'ready'
    updateButton(row)
  }

  function restoreCached(row, message, partial = false) {
    try {
      const cached = cachedValues(message, undefined, partial)
      if (cached?.some(Boolean)) { installLayers(row, message, cached); return !row.partial }
    } catch (e) {
      row.state = 'failed'
      row.error = reason(e)
      updateButton(row)
    }
    return false
  }

  async function hydrateFromDisk(row, message) {
    const langNow = targetLang
    const parts = [...new Set(message.blocks.flatMap(b => sections(b.text)))].filter(p => !cache.has(cacheKey(langNow, p)))
    if (!parts.length) return
    const found = await lookupDisk(parts)
    if (!Object.keys(found).length || langNow !== targetLang) return
    const marks = s => (s.match(/⟦[SEB]⟧/g) || []).join('')
    for (const [src, val] of Object.entries(found)) {
      if (val && marks(src) === marks(val)) remember(cacheKey(langNow, src), val)
    }
    if (rows.get(row.node) === row && row.state !== 'ready' && row.node.isConnected) {
      const current = answer(row.node)
      if (current?.text === row.text && restoreCached(row, current)) render()
    }
  }

  const maxBatch = 16, maxBatchChars = 3200, maxBatchMarks = 48
  const markCount = s => (s.match(/⟦[SEB]⟧/g) || []).length
  async function fillRows(batchRows) {
    const langNow = targetLang
    const local = new Map()
    const missing = []
    const seenParts = new Set()
    let oversized = false
    for (const row of batchRows) {
      for (const block of row.text.split('\n⟦P⟧\n')) {
        const parts = sections(block)
        if (!parts.length) oversized = true
        for (const part of parts) {
          if (seenParts.has(part)) continue
          seenParts.add(part)
          const value = cache.get(cacheKey(langNow, part))
          if (value) local.set(part, value)
          else missing.push(part)
        }
      }
    }
    const marks = s => (s.match(/⟦[SEB]⟧/g) || []).join('')
    if (missing.length) {
      const disk = await lookupDisk(missing)
      for (let i = missing.length - 1; i >= 0; i--) {
        const part = missing[i]
        if (disk[part] && marks(part) === marks(disk[part])) {
          local.set(part, disk[part])
          remember(cacheKey(langNow, part), disk[part])
          missing.splice(i, 1)
        }
      }
    }
    while (missing.length && batchRows.some(r => rows.get(r.node) === r)) {
      const batch = [missing.shift()]
      let length = batch[0].length
      let batchMarks = markCount(batch[0])
      while (missing.length && length + missing[0].length + 5 <= maxBatchChars &&
          batchMarks + markCount(missing[0]) <= maxBatchMarks && batch.length < maxBatch) {
        length += missing[0].length + 5
        batchMarks += markCount(missing[0])
        batch.push(missing.shift())
      }
      const values = (await translate(langNow, batch.join('\n⟦P⟧\n'))).split('⟦P⟧')
      if (values.length !== batch.length) throw new Error('incomplete')
      for (const [i, part] of batch.entries()) {
        const value = values[i].trim()
        const plain = value.replace(/⟦.⟧/g, '').trim()
        if (!plain || marks(part) !== marks(value)) continue
        if (langNow === 'fa' && !faRe.test(plain) && (part.match(/[a-z]{2,}/g) || []).length >= 3 && !isInvariantPassthrough(part, value)) continue
        if (langNow === 'zh' && !zhRe.test(plain) && (part.match(/[a-z]{2,}/g) || []).length >= 3 && !isInvariantPassthrough(part, value)) continue
        local.set(part, value)
        remember(cacheKey(langNow, part), value)
      }
      if (batch.some(part => !local.has(part))) throw new Error('incomplete')
    }
    if (oversized) throw new Error('size')
    return local
  }

  async function pump() {
    if ((running && running.epoch === generation) || !on || sending) return
    const now = Date.now()
    const queuedRows = [...rows.values()].filter(r =>
      r.state === 'queued' && r.node.isConnected &&
      !r.node.closest('[aria-busy=true],[data-streaming=true]') && !r.node.querySelector('[data-streaming=true]'))
    const settleMs = r => r.kind === 'qa' ? 120 : r.kind === 'thinking' ? 700 : (t3 && !r.final && !r.manual) ? 600 : (t3 && r.final) ? 120 : 200
    const candidates = queuedRows.filter(r => r.manual || now - r.changed >= settleMs(r))
    if (!candidates.length) {
      if (queuedRows.length && !settleTimer) {
        const wait = Math.max(50, Math.min(...queuedRows.map(r => settleMs(r) + 10 - (now - r.changed))))
        settleTimer = setTimeout(() => { settleTimer = null; pump() }, wait)
      }
      return
    }
    const primary = candidates.find(r => r.manual) || candidates.findLast(r => r.final) || candidates[0]
    const batchRows = [primary]
    let totalLen = primary.text.length
    let totalMarks = markCount(primary.text)
    for (const c of candidates) {
      if (batchRows.length >= maxBatch || totalLen + 5 >= maxBatchChars || totalMarks >= maxBatchMarks) break
      const cMarks = markCount(c.text)
      if (c === primary || c.manual !== primary.manual || totalLen + c.text.length + 5 > maxBatchChars || totalMarks + cMarks > maxBatchMarks) continue
      batchRows.push(c)
      totalLen += c.text.length + 5
      totalMarks += cMarks
    }
    const myEpoch = generation
    const snapshots = batchRows.map(r => ({row: r, node: r.node, text: r.text}))
    running = {epoch: myEpoch, rows: batchRows}
    for (const r of batchRows) { r.state = 'busy'; updateButton(r) }
    render()
    try {
      const local = await fillRows(batchRows)
      for (const {row, node, text} of snapshots) {
        if (rows.get(node) !== row || !node.isConnected) continue
        const current = answer(node)
        if (current?.text !== text) continue
        try {
          installLayers(row, current, cachedValues(current, local))
        } catch (e) {
          row.state = 'failed'
          row.error = reason(e)
          updateButton(row)
        }
      }
    } catch (e) {
      // Check SQLite once for any sibling rows salvaged before a failing block aborted the batch.
      const uncachedParts = []
      const langNow = targetLang
      for (const {row, node} of snapshots) {
        if (rows.get(node) !== row) continue
        const current = answer(node)
        if (!current) continue
        for (const b of current.blocks) for (const s of sections(b.text)) {
          if (!cache.has(cacheKey(langNow, s))) {
            lookedUp.delete(langNow + '|' + s)
            uncachedParts.push(s)
          }
        }
      }
      if (uncachedParts.length && !['auth', 'size', 'sensitive'].includes(e?.message)) {
        const salvaged = await lookupDisk([...new Set(uncachedParts)])
        if (myEpoch !== generation) return
        if (langNow === targetLang) {
          const marks = s => (s.match(/⟦[SEB]⟧/g) || []).join('')
          for (const [src, val] of Object.entries(salvaged)) {
            if (val && marks(src) === marks(val)) remember(cacheKey(langNow, src), val)
          }
        }
      }
      for (const {row, node} of snapshots) {
        if (rows.get(node) !== row) continue
        const current = answer(node)
        if (current?.text === row.text && restoreCached(row, current, row.kind !== 'qa')) continue
        row.state = 'failed'
        row.error = reason(e)
        updateButton(row)
      }
    } finally {
      if (running?.epoch === myEpoch) running = null
      const texts = new Set(snapshots.map(s => s.text))
      for (const other of rows.values()) {
        if (texts.has(other.text) && other.state !== 'ready' && other.node.isConnected) {
          const current = answer(other.node)
          if (current?.text === other.text) restoreCached(other, current)
        }
      }
      render()
      tick()
    }
  }

  last.onclick = () => {
    tick()
    const row = rows.get(messages().findLast(n => rows.has(n) && rows.get(n).kind !== 'thinking' &&
      paneId(n) === paneId(activeBox) && !n.closest('[data-subagent-panel-row],[role=dialog]')))
    if (!row) { status.textContent = tr('noReply'); return }
    if (!row.visible || row.state !== 'ready') toggle(row)
  }

  // T3 turns dashed lines into lists. The Markdown marker moves out of innerText.
  function listText(node) {
    if (node.nodeType === 3) return node.data
    const marker = node.matches?.('li[marker]') ? node.getAttribute('marker') + ' ' : ''
    if (!node.querySelector?.('li[marker]')) return marker + (node.innerText ?? '')
    return marker + Array.from(node.childNodes, listText).join('\n')
  }
  const read = el => (t3 ? listText(el) : el.innerText).replace(/\r/g, '').trim()
  const normalize = s => s.replace(/\s+/g, ' ').trim()
  const widget = special + ',a,[data-slot=context-chip-label]'
  const widgetAttrSel = '[href],[src],[alt],[source],[data-markdown-copy],[data-beautiful-mention],[data-attachment],[data-command],[data-mention]'
  const widgetAttrs = ['href', 'src', 'alt', 'source', 'data-markdown-copy', 'data-beautiful-mention', 'data-attachment', 'data-command', 'data-mention']
  const topWidgets = el => [...el.querySelectorAll(widget)].filter(w => !el.contains(w.parentElement.closest(widget)))
  function widgetSig(w) {
    const nodeType = [...w.classList].find(c => c.startsWith('node-')) || ''
    const attrs = []
    for (const node of [w, ...w.querySelectorAll(widgetAttrSel)]) {
      for (const a of widgetAttrs) {
        const v = node.getAttribute(a)
        if (v !== null) attrs.push(a + '=' + v)
      }
    }
    return JSON.stringify([w.tagName, nodeType, w.textContent.replace(/\s+/g, ' ').trim(), attrs])
  }
  const snapshotWidgets = el => topWidgets(el).map(widgetSig)
  function editableText(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const nodes = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      if (node.data.trim() && !el.contains(node.parentElement.closest(widget))) nodes.push(node)
    }
    return nodes
  }
  function intact(el, snap) {
    // Compare top-level widget fingerprints so ProseMirror/Lexical NodeView remounts (e.g. RTL->LTR) stay valid.
    const current = snapshotWidgets(el)
    return current.length === snap.length && snap.every((sig, i) => sig === current[i])
  }
  function selectTextNodes(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let first = null, lastNode = null
    while (walker.nextNode()) {
      if (!first) first = walker.currentNode
      lastNode = walker.currentNode
    }
    const sel = getSelection()
    if (first && lastNode) {
      sel.setBaseAndExtent(first, 0, lastNode, lastNode.length)
      return true
    }
    sel.selectAllChildren(el)
    return false
  }
  async function pasteIntoSelection(el, value) {
    const before = read(el)
    const epoch = generation, here = threadKey()
    const selected = () => epoch === generation && here === threadKey() && el.isConnected &&
      el.contains(getSelection().anchorNode) && el.contains(getSelection().focusNode)
    await new Promise(r => setTimeout(r, 0))
    if (!selected() || read(el) !== before) return false
    try {
      const dt = new DataTransfer()
      dt.setData('text/plain', value)
      const prevented = !el.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: dt}))
      if (prevented) {
        if (value === before) return true
        // Real Lexical/editor intercepted paste; wait up to 150ms for async commit so we never double-paste.
        for (let i = 0; i < 15 && read(el) === before; i++) {
          await new Promise(r => setTimeout(r, 10))
        }
      }
    } catch {}
    if (read(el) !== before) return true
    return selected() && document.execCommand('insertText', false, value)
  }
  async function replace(el, text, widgets) {
    if (!intact(el, widgets)) return false
    el.focus()
    const selection = getSelection()
    const isLexical = el.dataset.lexicalEditor === 'true'
    // Isolated worlds cannot see main-world JS properties like el.pmViewDesc; check ProseMirror's DOM class instead.
    const isProseMirror = t3 && el.classList.contains('ProseMirror')
    if (widgets.length) {
      const nodes = editableText(el)
      if (nodes.length !== text.length) return false
      for (let i = nodes.length - 1; i >= 0; i--) {
        const curNodes = isLexical ? editableText(el) : nodes
        const node = curNodes.length === text.length ? curNodes[i] : null
        if (!node || !el.contains(node) || !intact(el, widgets)) return false
        if (node.data === text[i]) continue
        // In-place Text.data update lets ProseMirror DOMObserver sync cleanly without Chrome inserting <br> before chips.
        if (isProseMirror && !text[i].includes('\n')) {
          node.data = text[i]
          continue
        }
        selection.setBaseAndExtent(node, 0, node, node.length)
        const ok = isLexical ? await pasteIntoSelection(el, text[i]) : document.execCommand('insertText', false, text[i])
        if (!ok) return false
      }
      return intact(el, widgets)
    }
    if (t3 && el.querySelector('li[marker]')) selection.selectAllChildren(el)
    else selectTextNodes(el)
    if (isLexical) return pasteIntoSelection(el, text)
    return document.execCommand('insertText', false, text)
  }
  const requestSelector = qaCandidateSel + ',[data-v2-item-type$="_request"]'
  function isSendButton(btn, box, includeDisabled = false) {
    if (!btn || (!includeDisabled && (btn.disabled || btn.getAttribute('aria-disabled') === 'true')) ||
        btn.closest(composer) !== box || box.contains(btn.closest(requestSelector))) return false
    const label = (btn.ariaLabel || btn.title || btn.value || btn.textContent || '').trim()
    if (/^(send|submit)\s+(an?\s+)?(answer|approval|response)\b/i.test(label)) return false
    return /^(?:send|queue|steer|ارسال|发送|enviar)(?:\s|$)|^submit(?: message| prompt)?(?:\s*\(.*\))?$/i.test(label) ||
      /^(?:input-)?(?:send|submit)(?:-message)?-button$/.test(btn.dataset.testid || '') ||
      (!label && btn.getAttribute('type') === 'submit')
  }
  function findSendButton(box) {
    if (!box) return null
    let fallback = null
    for (const b of box.querySelectorAll('button,[role=button]')) {
      if (host.contains(b) || !isSendButton(b, box)) continue
      if (b.ariaLabel || b.title || b.dataset.testid || b.textContent.trim()) return b
      fallback ||= b
    }
    return fallback
  }
  restore.onclick = async () => {
    if (!draft || sending || !draft.el.isConnected || !activeBox?.contains(draft.el) || draft.side !== paneId(activeBox) || read(draft.el) !== draft.after) return
    const snap = draft
    sending = true
    let ok = false
    try { ok = await replace(snap.el, snap.before, snap.widgets) }
    finally {
      sending = false
      if (ok) draft = null
      else status.textContent = tr('replaceFail')
      renderBar()
    }
  }

  function watchComposer(box) {
    const side = paneId(box)
    const target = side ? thread.slice(0, thread.lastIndexOf('/') + 1) + side : thread
    if (on && mode.value !== 'manual' && isChatThread(target) && !isDraftRoute(target)) postStore({type: 'watch', thread: target})
  }

  const slashCmdRe = /^(\s*\/[a-zA-Z][\w-]*)([ \t\n]+)([\s\S]+)$/
  const bareSlashRe = /^\s*\/[a-zA-Z][\w-]*\s*$/
  function splitSlashCommand(text) {
    const m = text.match(slashCmdRe)
    if (!m || !m[3].trim()) return null
    return {cmd: m[1].trim().toLowerCase(), prefix: m[1] + m[2], body: m[3]}
  }
  function extractSendSource(before, hasWidget) {
    if (!hasWidget) {
      const slash = splitSlashCommand(before)
      if (slash) return {slash, parts: null, source: slash.body, blocked: false}
      return {slash: null, parts: null, source: before, blocked: /^[/@]/.test(before)}
    }
    if (!before.length) return {slash: null, parts: [], source: '', blocked: true}
    if (bareSlashRe.test(before[0])) {
      const rest = before.slice(1)
      return {slash: {cmd: before[0].trim().toLowerCase(), bareNode0: true}, parts: rest, source: rest.join('\n⟦P⟧\n'), blocked: !rest.length}
    }
    const s0 = splitSlashCommand(before[0])
    if (s0) {
      const parts = [s0.body, ...before.slice(1)]
      return {slash: s0, parts, source: parts.join('\n⟦P⟧\n'), blocked: false}
    }
    return {slash: null, parts: before, source: before.join('\n⟦P⟧\n'), blocked: false}
  }

  async function send(el, button, key) {
    const widgets = snapshotWidgets(el)
    const original = read(el)
    const before = widgets.length ? editableText(el).map(n => n.data) : original
    const {slash, parts, source, blocked} = extractSendSource(before, !!widgets.length)
    if (blocked || !source || (widgets.length && before.some(t => t.includes('⟦P⟧')))) return
    draft = null
    const epoch = generation, here = thread
    const box = activeBox, side = paneId(box)
    const sameComposer = () => el.isConnected && box.contains(el) && here === threadKey() &&
      paneId(box) === side && !box.closest(inactive)
    const job = pendingSend = {}
    sending = true
    renderBar()
    status.textContent = tr('translatingMsg')
    try {
      const translatedPrompt = needsEnTranslation(source)
      const english = translatedPrompt ? await translate('en', source) : source
      if (epoch !== generation) return
      // Allow user to switch windows while translating — only abort if text was edited or thread changed.
      if (!sameComposer() || original !== read(el) || !intact(el, widgets)) {
        status.textContent = tr('msgChanged')
        return
      }
      const addHint = replyEn.checked && (!slash || slash.cmd === '/btw')
      if (!translatedPrompt && !addHint) {
        status.textContent = ''
        lastSendAt = Date.now()
        replay = true
        const submitBtn = isSendButton(button, box) ? button : findSendButton(box)
        if (submitBtn && !key?.ctrlKey && !key?.metaKey) submitBtn.click()
        else el.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, ...key}))
        return
      }
      const hintLine = hint.trim()
      const alreadyHinted = s => s.includes(hintLine)
      const combined = (!widgets.length && slash) ? slash.prefix + english : english
      let after = (!addHint || alreadyHinted(combined)) ? combined : combined + hint
      if (widgets.length) {
        const chunks = english.split('⟦P⟧')
        if (chunks.length !== parts.length || chunks.some(t => !t.trim() || /^[/@]/.test(t.trim()))) throw new Error('tokens')
        if (slash?.bareNode0) {
          after = [before[0], ...chunks.map((t, i) => before[i + 1].replace(/\S[\s\S]*\S|\S/, () => t.trim()))]
        } else if (slash) {
          const body0 = slash.body.replace(/\S[\s\S]*\S|\S/, () => chunks[0].trim())
          after = [slash.prefix + body0, ...chunks.slice(1).map((t, i) => before[i + 1].replace(/\S[\s\S]*\S|\S/, () => t.trim()))]
        } else {
          after = chunks.map((t, i) => before[i].replace(/\S[\s\S]*\S|\S/, () => t.trim()))
        }
        if (addHint && !alreadyHinted(after.join(' '))) after[after.length - 1] += ' ' + hintLine
      }
      const ok = await replace(el, after, widgets)
      if (epoch !== generation || !sameComposer()) return
      const expected = normalize(widgets.length ? after.join(' ') : after)
      const currentText = () => widgets.length ? editableText(el).map(n => n.data).join(' ') : read(el)
      const replaced = currentText()
      const canSubmit = () => ![...box.querySelectorAll('button:disabled,[aria-disabled=true]')]
        .some(b => isSendButton(b, box, true)) || !!findSendButton(box)
      // Plain text needs one editor commit. Rich drafts can remount chips after 30ms.
      await new Promise(resolve => setTimeout(resolve, widgets.length ? 40 : 16))
      // File chips can already be empty at the first read. Verify their original signatures after hydration.
      for (let i = 0; i < 30 && epoch === generation && sameComposer() &&
          currentText() === replaced && (!intact(el, widgets) || !canSubmit()); i++) {
        await new Promise(resolve => setTimeout(resolve, 25))
      }
      if (epoch !== generation || !sameComposer()) {
        if (epoch === generation) status.textContent = ''
        return
      }
      if (!intact(el, widgets) || currentText() !== replaced) {
        status.textContent = tr('msgChanged')
        return
      }
      draft = {el, side, before, widgets, after: read(el), valid: ok && normalize(replaced) === expected}
      if (!draft.valid) {
        status.textContent = tr('replaceFail')
        return
      }
      if (review.checked && translatedPrompt) {
        status.textContent = tr('draftReady')
        return
      }
      if (!canSubmit()) { status.textContent = tr('notSent'); return }
      status.textContent = ''
      watchComposer(box)
      lastSendAt = Date.now()
      replay = true
      const submitBtn = isSendButton(button, box) ? button : findSendButton(box)
      if (submitBtn && !key?.ctrlKey && !key?.metaKey) submitBtn.click()
      else el.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, ...key}))
      if (job.destination) setTimeout(() => {
        if (events.signal.aborted || epoch !== generation || here !== threadKey() || sending) return
        Array.from(document.querySelectorAll(threadRow)).find(row => rowKey(row) === job.destination)?.click()
      }, 0)
    } catch (e) {
      if (epoch === generation) status.textContent = `${reason(e)} — ${tr('notSent')}`
    } finally {
      replay = false
      if (epoch === generation) { pendingSend = null; sending = false; renderBar() }
    }
  }

  // Keep the originating composer and its paste selection until the host receives the send.
  function deferSwitch(e) {
    if (!pendingSend || replay || thread !== threadKey() || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    if (e.type === 'keydown' ? e.key !== 'Enter' && !(t3 && e.key === ' ') : e.button !== 0) return
    const row = e.target.closest?.(threadRow)
    if (!row || e.target.closest('button,a,[role=button],input,textarea,[role=menuitem]') !== row) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (e.type === 'mousedown') return
    pendingSend.destination = rowKey(row)
    status.textContent = tr('switchPending')
    renderBar()
  }
  for (const event of ['mousedown', 'click', 'keydown']) window.addEventListener(event, deferSwitch, options)

  function intercept(e) {
    if (!on || replay || host.contains(e.target)) return
    const box = t3 ? e.target.closest?.(composer) : activeBox
    if (!box?.contains(e.target) || box.closest(inactive) || box.contains(e.target.closest?.(requestSelector))) return
    const el = box.querySelector(editor)
    if (!el) return
    let button
    if (e.type === 'keydown') {
      if (!el.contains(e.target) || e.key !== 'Enter' || e.shiftKey || e.altKey || e.isComposing || el.getAttribute('aria-expanded') === 'true' || el.hasAttribute('aria-activedescendant')) return
    } else if (e.type === 'click' || e.submitter) {
      button = e.submitter || e.target.closest('button,[role=button]')
      if (!isSendButton(button, box)) return
    }
    if (t3 && !sending && (box !== activeBox || thread !== threadKey())) {
      tick(box)
      if (box !== activeBox) return
    }
    const value = read(el)
    const hasWidget = !!el.querySelector(widget)
    const before = hasWidget ? editableText(el).map(n => n.data) : value
    const {slash, source, blocked} = extractSendSource(before, hasWidget)
    const wantHint = replyEn.checked && (!slash || slash.cmd === '/btw')
    if (!sending && (!value || blocked ||
        (!wantHint && !needsEnTranslation(source)) ||
        draft && draft.el === el && draft.side === paneId(box) && draft.after === value && draft.valid && intact(el, draft.widgets))) {
      if (!sending && value) {
        baseline = false
        lastSendAt = Date.now()
        if (tail && !seenIds.has(tail)) {
          seenIds.add(tail)
          if (isChatThread(thread) && !isDraftRoute(thread)) saveView(thread)
        }
        status.textContent = ''
        watchComposer(box)
      }
      return
    }
    e.preventDefault()
    e.stopImmediatePropagation()
    if (!sending && !e.repeat) {
      baseline = false
      lastSendAt = Date.now()
      if (tail && !seenIds.has(tail)) {
        seenIds.add(tail)
        if (isChatThread(thread) && !isDraftRoute(thread)) saveView(thread)
      }
      send(el, button, {ctrlKey: e.ctrlKey, metaKey: e.metaKey})
    }
  }
  for (const event of ['keydown', 'click', 'submit']) window.addEventListener(event, intercept, options)

  let tail = null
  const remembered = new Map()
  const pendingEmpty = new WeakSet()
  let visiblePanes = new Set()
  function nodeKey(node, message) {
    const kind = nodeMeta.get(node)?.kind
    if (kind === 'qa' || kind === 'subagent' || kind === 'thinking') {
      return kind + ':' + hashText(message ? message.text.slice(0, 120) : (node.textContent || '').slice(0, 120))
    }
    if (node.dataset.messageId) return node.dataset.messageId
    const step = node.closest('[data-step-index]')
    if (step) {
      const base = step.dataset.stepIndex
      // Use stable DOM order across all prose bodies inside this step so revealing/hiding an earlier block never shifts IDs.
      const siblings = [...step.querySelectorAll('.text-base.leading-relaxed.select-text')].filter(b =>
        b.closest('[data-step-index]') === step && !b.closest('details,[data-testid=worked-for-collapsible],[data-testid=turn-cards-container],[data-chat-fa]') && !isAntigravityWorkedFor(b))
      const idx = siblings.indexOf(node)
      return idx > 0 ? `${base}:${idx}` : base
    }
    return 'h:' + hashText(message ? message.text.slice(0, 120) : (node.textContent || '').slice(0, 120))
  }

  function scan() {
    const nodes = messages()
    const active = new Set(nodes)
    const parsed = nodes.map(n => {
      const prev = rows.get(n)
      const side = paneId(n)
      const hostId = n.dataset.messageId ?? n.closest('[data-step-index]')?.dataset.stepIndex
      if (prev && prev.side === side && prev.hostId === hostId && prev.kind === (nodeMeta.get(n)?.kind || 'reply') &&
          !prev.changedDOM && !prev.observer.takeRecords().length) return {node: n, fast: prev, id: prev.id}
      return {node: n, prev, side, hostId}
    })
    // Pre-compute message for hash-keyed nodes so keys/anchor/lastSeenIdx hash the exact same prose as seenIds/tail.
    // Reserve existing choices even when an identical card is inserted earlier in the DOM.
    const usedKeys = new Set(parsed.map(item => item.fast?.id ?? item.prev?.id))
    const nextSuffix = new Map()
    const keys = parsed.map(item => {
      if (item.fast) return item.id
      const kind = nodeMeta.get(item.node)?.kind
      const needsHash = kind === 'qa' || kind === 'subagent' || kind === 'thinking' || (!item.node.dataset.messageId && !item.node.closest('[data-step-index]'))
      if (needsHash) item.preMsg = answer(item.node)
      const base = (item.side ? 'side:' + item.side + ':' : '') + nodeKey(item.node, item.preMsg || null)
      if (kind !== 'qa' && kind !== 'subagent' && kind !== 'thinking') return base
      item.base = base
      if (item.prev?.base === base) return item.prev.id
      let suffix = nextSuffix.get(base) || 0
      let id = base
      while (usedKeys.has(id)) id = `${base}#${++suffix}`
      nextSuffix.set(base, suffix)
      usedKeys.add(id)
      return id
    })
    const anchor = keys.indexOf(tail)
    const lastSeenIdx = keys.findLastIndex(k => seenIds.has(k))
    const refAnchor = Math.max(anchor, lastSeenIdx)
    const lastReplyIdx = parsed.findLastIndex(it => (nodeMeta.get(it.node)?.kind || 'reply') === 'reply')
    const hadNoSeen = seenIds.size === 0
    let dirty = false, sawNew = false, lastRenderedId = null, renderedCount = 0
    for (const row of rows.values()) {
      if (!active.has(row.node)) { forget(row); dirty = true }
    }
    parsed.forEach((item, i) => {
      const {node, fast, prev} = item
      const isReply = (nodeMeta.get(node)?.kind || 'reply') === 'reply'
      if (fast) {
        if (isReply) {
          lastRenderedId = item.id
          fast.final = t3 ? node.classList.contains('pb-4') : i === lastReplyIdx
        }
        renderedCount++
        return
      }
      if (prev) prev.changedDOM = false
      for (const control of node.querySelectorAll('[data-chat-translate]')) {
        if (control !== prev?.control) control.remove()
      }
      for (const layer of node.querySelectorAll('[data-chat-fa]')) {
        if (!owned.has(layer)) layer.remove()
      }
      for (const wrap of node.querySelectorAll('[data-chat-source]')) {
        if (!owned.has(wrap)) wrap.replaceWith(...wrap.childNodes)
      }
      if (!layers.has(node) && node.matches('[data-chat-display],[data-chat-dir],[data-chat-ph-orig]')) restoreEnglish(node)
      for (const el of node.querySelectorAll('[data-chat-display],[data-chat-dir],[data-chat-ph-orig]')) {
        if (!layers.has(el)) restoreEnglish(el)
      }
      const siblingHost = node.closest('button') || ((node.tagName === 'SPAN' || node.getAttribute('role') === 'radiogroup') ? node : null)
      if (siblingHost) {
        for (let sib = siblingHost.nextElementSibling; sib && sib.matches('[data-chat-translate],[data-chat-fa]'); ) {
          const next = sib.nextElementSibling
          if (sib !== prev?.control && !owned.has(sib)) sib.remove()
          sib = next
        }
      }
      syncContainers(node)
      const message = item.preMsg !== undefined ? item.preMsg : answer(node)
      const id = keys[i].startsWith('h:') && message ? 'h:' + hashText(message.text.slice(0, 120)) : keys[i]
      keys[i] = id
      if (prev && message && prev.text === message.text && prev.id === id && prev.hostId === item.hostId && prev.control.isConnected &&
          (prev.state !== 'ready' || message.blocks.every(b => layers.get(b.el)?.html === b.el.innerHTML))) {
        if (isReply) lastRenderedId = id
        renderedCount++
        if (prev.partial) {
          refreshLayers()
          restoreCached(prev, message, true)
          dirty = true
        } else if (prev.visible && prev.state === 'ready') dirty = true
        return
      }
      if (prev) { forget(prev); refreshLayers(); dirty = true }
      if (!message) {
        if (!proseParts(node).length) { pendingEmpty.add(node); return }
        // Already in target language (e.g. Persian): never treat as empty streaming placeholder, and keep seenIds/tail accurate.
        pendingEmpty.delete(node)
        if (isReply) lastRenderedId = id
        renderedCount++
        if (isReply && ((!knownThread && baseline) || (refAnchor >= 0 && i >= refAnchor) || seenIds.size === 0)) {
          if (seenIds.has(id)) seenIds.delete(id)
          else sawNew = true
          seenIds.add(id)
        }
        return
      }
      const wasEmpty = pendingEmpty.has(node)
      pendingEmpty.delete(node)
      if (isReply) lastRenderedId = id
      renderedCount++
      const old = remembered.get(id)
      const unseenOnKnown = isReply && baseline && knownThread && (refAnchor >= 0 ? i > refAnchor : hadNoSeen) && !seenIds.has(id)
      const fresh = unseenOnKnown || (!baseline && (wasEmpty || !!prev || (old ? old !== message.text :
        (isReply ? (refAnchor >= 0 ? i > refAnchor : hadNoSeen) : true))))
      const row = addRow(message, fresh && (!item.side || visiblePanes.has(item.side)), id)
      row.hostId = item.hostId
      row.base = item.base
      row.side = item.side
      row.final = isReply ? (t3 ? node.classList.contains('pb-4') : i === lastReplyIdx) : true
      if (unseenOnKnown && (row.final || i < nodes.length - 1)) row.changed = 0
      if (remembered.size >= 300) remembered.delete(remembered.keys().next().value)
      remembered.set(id, message.text)
      // Only record/refresh IDs at or below refAnchor (or fresh / first-time baseline) so old history never evicts newest IDs.
      if (isReply && (fresh || (!knownThread && baseline) || (refAnchor >= 0 && i >= refAnchor) || seenIds.size === 0)) {
        if (seenIds.has(id)) seenIds.delete(id)
        else sawNew = true
        seenIds.add(id)
      }
      if (!restoreCached(row, message)) hydrateFromDisk(row, message)
      dirty = true
    })
    if (t3) visiblePanes = new Set([...document.querySelectorAll(sidePane)].filter(p => !p.closest(inactive)).map(paneId))
    if (lastRenderedId && (!tail || (!knownThread && baseline) || refAnchor >= 0 || seenIds.size === 0)) tail = lastRenderedId
    if (sawNew && keys.length && isChatThread(thread) && !isDraftRoute(thread)) saveView(thread)
    // Stay in baseline while empty (no rendered messages yet) or still hydrating chunks; clear after 900ms stable (or on user send).
    if (baseline && renderedCount > 0) {
      if (renderedCount !== baselineCount) {
        baselineCount = renderedCount
        baselineSettleAt = Date.now()
      } else if (Date.now() - baselineSettleAt >= 900) {
        baseline = false
      }
    }
    if (dirty) render()
    pump()
  }

  function positionMenus() {
    provider.positionMenu()
    mode.positionMenu()
  }
  $('#actions').addEventListener('scroll', positionMenus, {passive:true})
  let lastBubbleKey = ''
  function syncLaunchers(boxes) {
    let changed = false
    for (const [box, {mount}] of extraLaunchers) {
      if (box !== activeBox && boxes.includes(box)) continue
      mount.remove()
      sizeObserver.unobserve(box)
      extraLaunchers.delete(box)
      changed = true
    }
    for (const box of boxes) {
      if (box === activeBox || extraLaunchers.has(box)) continue
      const mount = document.createElement('div')
      mount.dataset.chatLauncher = ''
      mount.composer = box
      const root = mount.attachShadow({mode: 'closed'})
      const section = document.createElement('section')
      section.className = 'bar collapsed'
      section.innerHTML = launcher
      const button = section.querySelector('button')
      button.removeAttribute('aria-controls')
      button.onclick = () => {
        tick(box)
        if (activeBox !== box) return
        if (collapsed) collapse.click()
        collapse.focus({preventScroll: true})
      }
      root.append(ui.querySelector('style').cloneNode(true), section)
      tooltips(root)
      extraLaunchers.set(box, {mount, section, button})
      document.body.append(mount)
      sizeObserver.observe(box)
      changed = true
    }
    if (changed) renderBar()
  }

  function positionLauncher(box, mount, section) {
    const r = box.getBoundingClientRect()
    const bounds = extraLaunchers.size && box.closest(sidePane + ',[data-chat-column]')?.getBoundingClientRect()
    const right = r.right + 56 <= (bounds?.right ?? innerWidth), left = !right && r.left >= (bounds?.left ?? 0) + 56
    const x = right ? r.right + 8 : left ? r.left - 48 : Math.max(8, Math.min(innerWidth-48, r.right-44))
    const compact = !right && !left && r.top < 156 && r.bottom + 56 > innerHeight
    const y = right || left ? r.bottom - 44 : r.top >= 156 ? r.top - 48 : r.bottom + 8
    const top = compact ? Math.max(0, Math.floor(r.top)-32) : Math.min(innerHeight-48, Math.max(108, Math.round(y)))
    const style = `left:${Math.round(x)}px;top:${top}px;--space:${top-56}px`
    if (mount.getAttribute('style') !== style) {
      mount.setAttribute('style', style)
      section.dataset.compact = String(compact)
      if (mount === host) positionMenus()
    }
    return r
  }
  function positionBar() {
    if (!activeBox || !host.isConnected) return
    for (const [box, {mount, section}] of extraLaunchers) positionLauncher(box, mount, section)
    const r = positionLauncher(activeBox, host, bar)
    const statusText = status.textContent
    const tipInBar = tipTarget?.getRootNode() === ui
    const bubbleKey = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)},${innerWidth}x${innerHeight}|${collapsed}|${statusText}|${tipInBar ? (tipTarget.id + ':' + tip.textContent) : ''}`
    if (bubbleKey !== lastBubbleKey) {
      lastBubbleKey = bubbleKey
      if (statusText) placeBubble(status, collapse, r)
      if (tipInBar) placeBubble(tip, tipTarget, r)
    }
  }
  const sizeObserver = new ResizeObserver(positionBar)
  window.addEventListener('resize', () => { positionBar(); hideSelection() }, {signal:events.signal})
  let firstRun = initial?.appState === null
  function tick(preferred) {
    if (events.signal.aborted) return
    lastTickAt = Date.now()
    if (document.documentElement.dataset.chatTranslateEpoch !== instanceEpoch) {
      globalThis.removeChatTranslate?.()
      return
    }
    const next = threadKey()
    const chatRoute = isChatThread(next)
    const boxes = chatRoute ? Array.from(document.querySelectorAll(composer)).filter(b => b.querySelector(editor) && !b.closest(inactive) && b.getClientRects().length) : []
    const box = (sending && boxes.includes(activeBox) && activeBox) || boxes.find(b => b === preferred) ||
      boxes.find(b => b.contains(document.activeElement)) || boxes.find(b => b === activeBox) || boxes[0]
    const threadChanged = next !== thread
    if (t3 && !threadChanged && box && activeBox && box !== activeBox && !sending) {
      if (draft) parkedDrafts.set(activeBox, draft)
      sizeObserver.unobserve(activeBox)
      activeBox = box
      draft = parkedDrafts.get(box)
      parkedDrafts.delete(box)
      status.textContent = draft ? tr('draftReady') : ''
      closeBar()
      renderBar()
    } else if (box !== activeBox || threadChanged) {
      const prevThread = thread
      const fromDraftToNew = threadChanged && isDraftRoute(thread) && !isDraftRoute(next) && (Date.now() - lastSendAt < 15000)
      if (threadChanged) {
        if (isChatThread(prevThread) && !isDraftRoute(prevThread) && (seenIds.size > 0 || !baseline)) {
          saveView(prevThread)
          if (on && mode.value !== 'manual') postStore({type: 'watch', thread: prevThread})
        }
        thread = next
        postStore({type: 'activeThread', thread: isChatThread(thread) && !isDraftRoute(thread) ? thread : ''})
        loadView(thread)
        remembered.clear()
        tail = null
      }
      route = location.href
      if (fromDraftToNew && box === activeBox && sending) {
        // Keep in-flight prompt send alive while New Conversation redirects to its assigned UUID.
        baseline = false
        if (on && mode.value !== 'manual' && isChatThread(thread)) postStore({type: 'watch', thread})
      } else {
        draft = null
        parkedDrafts = new WeakMap()
        visiblePanes.clear()
        reset(true)
        if (fromDraftToNew) {
          baseline = false
          if (on && mode.value !== 'manual' && isChatThread(thread)) postStore({type: 'watch', thread})
        }
        activeBox = box
        sizeObserver.disconnect()
        host.remove()
      }
    } else if (route !== location.href) {
      route = location.href
    }
    if (t3) syncLaunchers(boxes)
    if (!box || !chatRoute) {
      if (t3 && on && chatRoute && document.querySelector('[data-subagent-panel-row],[data-side-chat-pane],[role=dialog] section[aria-label] > h3 + p.whitespace-pre-wrap')) scan()
      return
    }
    if (!host.isConnected) {
      document.getElementById(host.id)?.remove()
      document.body.append(host)
      sizeObserver.observe(status)
      if (firstRun) { firstRun = false; openSettings('help', true) }
    }
    sizeObserver.observe(box)
    positionBar()
    if (draft && !sending && (!box.contains(draft.el) || paneId(box) !== draft.side || read(draft.el) !== draft.after)) {
      draft = null
      status.textContent = ''
      render()
    }
    if (on) scan()
  }

  applyI18n()
  render()
  postStore({type: 'activeThread', thread: isChatThread(thread) && !isDraftRoute(thread) ? thread : ''})
  tick()
  document.addEventListener('chat-translate-replace', e => {
    if (e.detail !== instanceEpoch) globalThis.removeChatTranslate?.()
  }, {signal: events.signal})
  globalThis.chatTranslationTick = () => {
    if (on && (document.hidden || !document.hasFocus() || Date.now() - lastTickAt >= 900)) tick()
  }
  document.addEventListener('visibilitychange', tick, options)
  const timer = setInterval(tick, 300)
  globalThis.removeChatTranslate = () => {
    on = false
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = null }
    reset(true)
    sizeObserver.disconnect()
    for (const {mount} of extraLaunchers.values()) mount.remove()
    extraLaunchers.clear()
    events.abort()
    clearInterval(timer)
    refreshLayers(true)
    rtlStyle.remove()
    host.remove()
    modalHost.remove()
    delete globalThis.chatResult
    delete globalThis.chatStoreResult
    delete globalThis.chatCacheSeed
    delete globalThis.chatTranslationTick
    return cache
  }
}
