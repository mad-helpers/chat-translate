(app, models, initial = null) => {
  const previous = globalThis.removeChatTranslate?.()
  // Tear down any prior isolated world instance left behind by a bridge reconnect.
  const instanceEpoch = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
  document.documentElement.dataset.chatTranslateEpoch = instanceEpoch
  document.dispatchEvent(new CustomEvent('chat-translate-replace', {detail: instanceEpoch}))

  const t3 = app === "t3code"
  const composer = t3 ? '[data-chat-composer-form]' : '[data-testid="agent-input-box"]'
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
      customLangPh: 'Or type any language (e.g. Arabic, French, Japanese, German)',
      secBehavior: 'Sending', reviewDraft: 'Review translated draft before sending',
      replyInEn: 'Ask assistant to reply in English',
      blockSensitive: 'Block sensitive text and unclosed code fences',
      secKeys: 'API Providers (Encrypted locally)',
      keySaved: 'Saved ••••••••', keyPlaceholder: 'Enter API key', clearKey: 'Clear',
      modelLabel: 'Model', secCli: 'Local CLI Models',
      effort: 'Effort', automatic: 'Model default', otherModel: 'Enter model ID', manualModel: 'Model list unavailable. Enter a model ID or reopen Settings to retry.',
      weekly: 'Weekly quota · Antigravity', remaining: 'remaining', used: 'Est. translation cost', perCall: 'Per call', workday: '11 h at sampled pace',
      confidence: 'Approx. 95% interval per call', windows: 'Active intervals', idle: 'Idle', measured: 'Calls sampled',
      collecting: 'Waiting for a clear change across at least 3 active and 2 idle intervals. Other account activity can affect estimates.',
      offMeter: 'Weekly meter unavailable. Check your Antigravity sign-in and CLI.', paused: 'Turn on Antigravity translation to collect samples.',
      trial: 'Synthetic benchmark', runTrial: 'Run benchmark', confirmTrial: 'Use up to 7 calls', trialHint: 'Uses the saved Antigravity model for all steps. Keep the account idle for several minutes.',
      running: 'Measuring weekly quota…', trialError: 'No result. Check the CLI and retry when the account is idle.',
      directFa: 'Persian', directEn: 'English', previous: 'English + previous', updated: 'English + optimized', localHit: 'English + cached',
      netSaved: 'Estimated net saving', netExtra: 'Estimated extra cost', vsFa: 'vs direct Persian', trials: 'Completed trials',
      trialLimit: 'One trial can reflect startup and reporting delays. Repeat before drawing conclusions.',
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
      customLangPh: '或输入任意语言（如 Japanese、French、Arabic、German）',
      secBehavior: '发送行为', reviewDraft: '发送前先检查英文草稿',
      replyInEn: '要求助手用英语回复',
      blockSensitive: '拦截敏感文本和未闭合代码块',
      secKeys: 'API 服务商（本地加密保存）',
      keySaved: '已保存 ••••••••', keyPlaceholder: '输入 API 密钥', clearKey: '清除',
      modelLabel: '模型', secCli: '本地 CLI 模型',
      effort: '推理强度', automatic: '模型默认值', otherModel: '输入模型 ID', manualModel: '模型列表不可用。请输入模型 ID 或重新打开设置重试。',
      weekly: '每周额度 · Antigravity', remaining: '剩余', used: '预计翻译用量', perCall: '每次调用', workday: '按采样速度估算 11 小时',
      confidence: '每次调用约 95% 置信区间', windows: '活跃时段', idle: '空闲时段', measured: '采样调用',
      collecting: '等待至少 3 个活跃时段和 2 个空闲时段的明确变化。其他账户活动会影响估算。',
      offMeter: '无法读取每周额度。请检查 Antigravity 登录状态和 CLI。', paused: '开启 Antigravity 翻译以采集样本。',
      trial: '模拟基准测试', runTrial: '运行测试', confirmTrial: '最多调用 7 次', trialHint: '全部步骤使用已保存的 Antigravity 模型。请让账户保持空闲几分钟。',
      running: '正在测量每周额度…', trialError: '未获得结果。请检查 CLI 并在账户空闲时重试。',
      directFa: '波斯语', directEn: '英语', previous: '英语 + 原版翻译', updated: '英语 + 优化翻译', localHit: '英语 + 本地缓存',
      netSaved: '预计净节省', netExtra: '预计额外消耗', vsFa: '相比直接使用波斯语', trials: '完成测试次数',
      trialLimit: '单次测试会受启动和上报延迟影响。请重复测试后再下结论。',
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
      customLangPh: 'یا هر زبان دلخواهی بنویس (مثلاً Arabic، French، Japanese، German)',
      secBehavior: 'ارسال پیام', reviewDraft: 'بررسی پیش‌نویس انگلیسی قبل از ارسال',
      replyInEn: 'درخواست پاسخ انگلیسی از دستیار',
      blockSensitive: 'مسدود کردن متن حساس و بلوک کد بسته‌نشده',
      secKeys: 'سرویس‌های API (ذخیرهٔ رمزگذاری‌شده روی سیستم)',
      keySaved: 'ذخیره شده ••••••••', keyPlaceholder: 'کلید API را وارد کن', clearKey: 'حذف کلید',
      modelLabel: 'مدل', secCli: 'مدل‌های CLI محلی',
      effort: 'سطح استدلال', automatic: 'پیش‌فرض مدل', otherModel: 'ورود شناسهٔ مدل', manualModel: 'فهرست مدل‌ها در دسترس نیست. شناسه را وارد کنید یا تنظیمات را دوباره باز کنید.',
      weekly: 'سهمیهٔ هفتگی Antigravity', remaining: 'باقی‌مانده', used: 'برآورد مصرف ترجمه', perCall: 'هر درخواست', workday: '۱۱ ساعت با همین روند',
      confidence: 'بازهٔ اطمینان تقریبی ۹۵٪ برای هر درخواست', windows: 'بازه‌های فعال', idle: 'بدون ترجمه', measured: 'درخواست‌های سنجیده‌شده',
      collecting: 'برای برآورد، تغییر سهمیه باید در دست‌کم ۳ بازهٔ فعال و ۲ بازهٔ بدون ترجمه قابل تشخیص باشد. فعالیت‌های دیگر حساب روی نتیجه اثر می‌گذارند.',
      offMeter: 'سهمیهٔ هفتگی در دسترس نیست. ورود به حساب و ابزار خط فرمان Antigravity را بررسی کنید.', paused: 'برای نمونه‌گیری، ترجمه با Antigravity را روشن کنید.',
      trial: 'آزمون با متن نمونه', runTrial: 'اجرای آزمون', confirmTrial: 'مصرف حداکثر ۷ درخواست', trialHint: 'همهٔ مراحل از مدل ذخیره‌شدهٔ Antigravity استفاده می‌کنند. چند دقیقه از حساب استفاده نکنید.',
      running: 'در حال سنجش سهمیهٔ هفتگی…', trialError: 'نتیجه‌ای ثبت نشد. ابزار خط فرمان را بررسی کنید و وقتی حساب آزاد است دوباره تلاش کنید.',
      directFa: 'فارسی مستقیم', directEn: 'انگلیسی مستقیم', previous: 'انگلیسی با ترجمهٔ قبلی', updated: 'انگلیسی با ترجمهٔ بهینه', localHit: 'انگلیسی با کش محلی',
      netSaved: 'برآورد صرفه‌جویی خالص', netExtra: 'برآورد مصرف اضافه', vsFa: 'نسبت به فارسی مستقیم', trials: 'آزمون‌های کامل',
      trialLimit: 'هزینهٔ راه‌اندازی و تأخیر در ثبت مصرف روی نتیجه اثر می‌گذارند. یک آزمون برای نتیجه‌گیری کافی نیست.',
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
      customLangPh: 'O escribe cualquier idioma (ej. French, German, Japanese, Arabic)',
      secBehavior: 'Envío', reviewDraft: 'Revisar borrador en inglés antes de enviar',
      replyInEn: 'Pedir al asistente que responda en inglés',
      blockSensitive: 'Bloquear texto sensible y bloques de código sin cerrar',
      secKeys: 'Proveedores API (cifrado local)',
      keySaved: 'Guardada ••••••••', keyPlaceholder: 'Introduce la clave API', clearKey: 'Borrar',
      modelLabel: 'Modelo', secCli: 'Modelos CLI locales',
      effort: 'Esfuerzo', automatic: 'Predeterminado', otherModel: 'Escribir ID del modelo', manualModel: 'Lista no disponible. Escribe el ID o vuelve a abrir Ajustes.',
      weekly: 'Cuota semanal · Antigravity', remaining: 'disponible', used: 'Traducción estimada', perCall: 'Por solicitud', workday: '11 h al ritmo observado',
      confidence: 'Intervalo aprox. del 95 % por solicitud', windows: 'Intervalos activos', idle: 'Inactivos', measured: 'Solicitudes medidas',
      collecting: 'Se necesita una variación clara en al menos 3 intervalos activos y 2 inactivos. Otra actividad de la cuenta puede afectar a la estimación.',
      offMeter: 'Cuota semanal no disponible. Comprueba tu sesión y la CLI de Antigravity.', paused: 'Activa la traducción con Antigravity para tomar muestras.',
      trial: 'Prueba con textos de ejemplo', runTrial: 'Iniciar prueba', confirmTrial: 'Usar hasta 7 solicitudes', trialHint: 'Se usa el modelo guardado de Antigravity en todos los pasos. Deja la cuenta libre unos minutos.',
      running: 'Midiendo la cuota semanal…', trialError: 'Sin resultados. Revisa la CLI y vuelve a intentarlo con la cuenta libre.',
      directFa: 'Persa', directEn: 'Inglés', previous: 'Inglés + anterior', updated: 'Inglés + optimizada', localHit: 'Inglés + caché',
      netSaved: 'Ahorro neto estimado', netExtra: 'Coste extra estimado', vsFa: 'frente al persa directo', trials: 'Pruebas completas',
      trialLimit: 'El arranque y los retrasos del medidor pueden afectar al resultado. Repite la prueba antes de sacar conclusiones.',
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
  `
  document.head.append(rtlStyle)

  // App-tailored palettes verified against WCAG 2.2 AA (>=4.5:1 text, >=3:1 borders/focus).
  const theme = t3 ? {
    barBg: '#1b1b1f', barBorder: '#2e2e36', barRadius: '12px', ctrlRadius: '6px',
    ctrlBg: '#24242a', ctrlHover: '#2d2d35', ctrlBorder: '#6e6e7a',
    fg: '#f2f2f5', muted: '#b4b4be',
    onBg: '#8fd6c4', onFg: '#0d1c19', focus: '#a8e0ff',
    chipBg: '#202026', chipHover: '#2a2a32', chipBorder: '#727280', chipFg: '#e4e4ea',
    menuBg: '#1f1f25', menuHover: '#2c2c35', menuSelBg: '#2b3a36',
    inputBg: '#141418', danger: '#f87171',
  } : {
    barBg: '#141d28', barBorder: '#2b3b4d', barRadius: '14px', ctrlRadius: '8px',
    ctrlBg: '#1b2736', ctrlHover: '#223143', ctrlBorder: '#627b91',
    fg: '#e6ecef', muted: '#a8bccb',
    onBg: '#7fb6ae', onFg: '#0b1115', focus: '#9bd4cb',
    chipBg: '#16202c', chipHover: '#1f2e3f', chipBorder: '#5a7287', chipFg: '#dce6ee',
    menuBg: '#141d28', menuHover: '#1e2c3d', menuSelBg: '#1d3438',
    inputBg: '#0e151e', danger: '#f87171',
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
  const tr = key => (I18N[uiLang] || I18N.en)[key] || I18N.en[key] || key

  // Unified 16x16 line-icon family (stroke-width 1.5, matching host IDE action controls).
  const ICONS = {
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
  host.id = "chat-translate-desktop"
  const ui = host.attachShadow({mode: 'closed'})
  ui.innerHTML = `<style>
    :host{display:block;color-scheme:dark;min-width:0;width:100%;order:-1;position:relative;z-index:20}
    *{box-sizing:border-box}
    section.bar{color:${theme.fg};background:${theme.barBg};border:1px solid ${theme.barBorder};border-radius:${theme.barRadius};font:400 13px/1.45 Vazirmatn,system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;letter-spacing:0;padding:6px 8px;margin-block:0 8px}
    section.bar.collapsed{width:fit-content;margin-inline-start:auto;padding:3px 8px;margin-block:0 6px;border-radius:10px}
    section.bar[dir=rtl].collapsed{margin-inline-start:0;margin-left:auto}
    section.bar.collapsed nav>*:not(#collapse):not(#mini-busy){display:none !important}
    nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    button{display:inline-flex;align-items:center;gap:6px;background:${theme.ctrlBg};color:inherit;border:1px solid ${theme.ctrlBorder};border-radius:${theme.ctrlRadius};min-height:28px;padding:2px 10px;font:inherit;letter-spacing:0;cursor:pointer;transition:background-color 140ms ease,border-color 140ms ease,color 140ms ease,transform 100ms ease}
    button[hidden],[hidden]{display:none !important}
    .icon-btn{padding:2px 6px;min-width:28px;justify-content:center;background:transparent;border-color:transparent;color:${theme.muted}}
    .icon-btn svg{width:16px;height:16px;flex:none;transition:transform 140ms ease}
    .icon-btn[aria-pressed=true]{background:${theme.menuSelBg};border-color:${theme.onBg};color:${theme.fg}}
    section.bar.collapsed #collapse{padding:2px 4px;color:${theme.fg}}
    section.bar.collapsed #collapse::before{content:'';width:6px;height:6px;border-radius:9999px;background:${theme.muted};flex:none}
    section.bar.collapsed[data-on=true] #collapse::before{background:${theme.onBg}}
    section.bar.collapsed #collapse svg{transform:rotate(180deg)}
    #mini-busy{display:none;align-items:center;gap:5px;font-size:11.5px;color:${theme.muted};padding-inline:2px 4px;white-space:nowrap}
    #mini-busy svg{width:13px;height:13px;flex:none}
    @keyframes ct-spin{to{transform:rotate(360deg)}}
    svg.spin{animation:ct-spin 900ms linear infinite}
    @media (prefers-reduced-motion:reduce){svg.spin{animation:none}}
    section.bar.collapsed #mini-busy:not([hidden]){display:inline-flex}
    #power::before{content:'';width:6px;height:6px;border-radius:9999px;background:${theme.muted};flex:none}
    #power[aria-pressed=true]{color:${theme.onFg};background:${theme.onBg};border-color:${theme.onBg};font-weight:500}
    #power[aria-pressed=true]::before{background:${theme.onFg}}
    .dd{position:relative;display:inline-flex}
    .dd-btn{justify-content:space-between;gap:8px;min-width:0}
    .dd-btn svg{width:12px;height:12px;flex:none;opacity:.8;transition:transform 140ms ease}
    .dd-btn[aria-expanded=true] svg{transform:rotate(180deg)}
    .dd-menu{position:absolute;bottom:calc(100% + 6px);inset-inline-start:0;min-width:100%;width:max-content;max-width:260px;max-height:240px;overflow-y:auto;background:${theme.menuBg};border:1px solid ${theme.ctrlBorder};border-radius:10px;padding:4px;box-shadow:0 10px 28px rgba(0,0,0,.45);z-index:50;display:flex;flex-direction:column;gap:2px}
    .dd-opt{width:100%;justify-content:space-between;border:1px solid transparent;background:transparent;border-radius:6px;min-height:30px;padding:4px 10px;text-align:start;white-space:nowrap}
    .dd-opt[aria-selected=true]{background:${theme.menuSelBg};border-color:${theme.onBg};color:${theme.fg};font-weight:500}
    .dd-opt small{color:${theme.muted};font-size:11px;margin-inline-start:8px}
    @media (hover:hover){button:not(:disabled):hover{background:${theme.ctrlHover};border-color:${theme.fg}}.icon-btn:not(:disabled):hover{background:${theme.ctrlHover};border-color:${theme.ctrlBorder};color:${theme.fg}}.icon-btn[aria-pressed=true]:not(:disabled):hover{background:${theme.menuSelBg};border-color:${theme.fg}}#power[aria-pressed=true]:not(:disabled):hover{background:${theme.onBg};border-color:${theme.fg}}.dd-opt:hover{background:${theme.menuHover};border-color:transparent}}
    button:not(:disabled):active{transform:scale(.98)}
    :focus-visible{outline:2px solid ${theme.focus};outline-offset:2px}
    button:disabled{opacity:.55;cursor:default}
    output#status{color:${theme.muted};font-size:12.5px;overflow-wrap:anywhere;margin-inline-start:auto}
  </style>
  <section class="bar" lang="en" dir="ltr"><nav>
    <button id="collapse" class="icon-btn" type="button" aria-expanded="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M2 10h12"/><path d="m6 5.5 2 2 2-2"/></svg></button>
    <span id="mini-busy" hidden>${ICONS.spinner}<span class="mini-label"></span></span>
    <button id="power" type="button" aria-pressed="false"></button>
    <div class="dd" data-dd="provider"><button id="provider" class="dd-btn" type="button" dir="ltr" aria-haspopup="listbox" aria-expanded="false" aria-controls="dd-menu-provider"><span class="dd-label"></span><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg></button><div id="dd-menu-provider" class="dd-menu" role="listbox" dir="ltr" hidden></div></div>
    <div class="dd" data-dd="mode"><button id="mode" class="dd-btn" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="dd-menu-mode"><span class="dd-label"></span><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg></button><div id="dd-menu-mode" class="dd-menu" role="listbox" hidden></div></div>
    <button id="show" class="icon-btn" type="button" aria-pressed="false" hidden>${ICONS.eye}</button>
    <button id="last" class="icon-btn" type="button" hidden>${ICONS.last}</button>
    <button id="restore" class="icon-btn" type="button" hidden>${ICONS.undo}</button>
    <button id="settings" class="icon-btn" type="button"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.2"/><path d="M13.3 8a5.4 5.4 0 0 0-.1-1l1.4-1.1-1.3-2.2-1.7.7a5.3 5.3 0 0 0-1.7-1L9.6 1.6H6.4l-.3 1.8a5.3 5.3 0 0 0-1.7 1l-1.7-.7-1.3 2.2L2.8 7a5.4 5.4 0 0 0 0 2l-1.4 1.1 1.3 2.2 1.7-.7a5.3 5.3 0 0 0 1.7 1l.3 1.8h3.2l.3-1.8a5.3 5.3 0 0 0 1.7-1l1.7.7 1.3-2.2L13.2 9c.1-.3.1-.7.1-1Z"/></svg></button>
    <output id="status" role="status"></output>
  </nav></section>`

  // Top-level Shadow DOM host for Settings popup so it escapes composer z-index / overflow clipping.
  document.getElementById('chat-translate-modal')?.remove()
  const modalHost = document.createElement('div')
  modalHost.id = 'chat-translate-modal'
  modalHost.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none'
  const modalUi = modalHost.attachShadow({mode: 'closed'})
  modalUi.innerHTML = `<style>
    :host{color-scheme:dark}
    *{box-sizing:border-box}
    button{display:inline-flex;align-items:center;gap:6px;background:${theme.ctrlBg};color:${theme.fg};border:1px solid ${theme.ctrlBorder};border-radius:${theme.ctrlRadius};min-height:28px;padding:2px 10px;font:inherit;letter-spacing:0;cursor:pointer;transition:background-color 140ms ease,border-color 140ms ease,color 140ms ease,transform 100ms ease}
    button[hidden],[hidden]{display:none !important}
    .icon-btn{padding:2px 6px;min-width:28px;justify-content:center;background:transparent;border-color:transparent;color:${theme.muted}}
    .icon-btn svg{width:16px;height:16px;flex:none}
    @media (hover:hover){button:not(:disabled):hover{background:${theme.ctrlHover};border-color:${theme.fg}}.icon-btn:not(:disabled):hover{background:${theme.ctrlHover};border-color:${theme.ctrlBorder};color:${theme.fg}}}
    button:not(:disabled):active{transform:scale(.98)}
    :focus-visible{outline:2px solid ${theme.focus};outline-offset:2px}
    button:disabled{opacity:.55;cursor:default}
    .backdrop{position:fixed;inset:0;background:rgba(6,10,15,.62);display:flex;align-items:center;justify-content:center;padding:16px;pointer-events:auto}
    .dialog{width:min(540px,100%);max-height:min(84vh,680px);display:flex;flex-direction:column;background:${theme.barBg};color:${theme.fg};border:1px solid ${theme.ctrlBorder};border-radius:14px;box-shadow:0 20px 56px rgba(0,0,0,.55);font:400 13px/1.5 Vazirmatn,system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;letter-spacing:0;overflow:hidden}
    .dlg-head{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid ${theme.barBorder}}
    .dlg-head h2{margin:0;margin-inline-end:auto;font-size:15px;font-weight:600}
    #usage-open{margin-inline:8px;font-size:12px}
    #usage-open svg{color:${theme.onBg}}
    #usage{gap:14px;font-variant-numeric:tabular-nums}
    #usage .row{justify-content:space-between}
    #usage .seg button[aria-pressed=true]{color:${theme.onFg};background:${theme.onBg};border-color:${theme.onBg}}
    #usage-summary,#usage-breakdown{display:grid;grid-template-columns:1.35fr 1fr .7fr;gap:8px}
    #usage-summary>div,#usage-breakdown>div{display:grid;grid-row:span 2;grid-template-rows:subgrid;row-gap:0}
    #usage-breakdown{border-block:1px solid ${theme.barBorder};padding:12px 0}
    #usage small,#usage-note,#usage-status{font-size:12px;color:${theme.muted}}
    #usage-summary bdi,#usage-breakdown bdi{display:block;font-weight:550;font-size:15px}
    #usage-summary bdi{font-size:clamp(17px,4.6vw,24px)}
    #usage-summary>div:nth-child(2) bdi{color:${theme.onBg}}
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
    @media(max-width:470px){#usage-summary,#usage-breakdown{grid-template-columns:1.23fr 1.1fr .8fr}#usage-breakdown bdi{font-size:13px}#usage .seg button{padding-inline:6px}}
    .dlg-body{padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:16px}
    .group{display:flex;flex-direction:column;gap:8px}
    .group-title{font-size:12px;font-weight:600;color:${theme.muted};margin:0}
    .grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .field{display:flex;flex-direction:column;gap:4px;min-width:0}
    .field label{font-size:12px;color:${theme.muted}}
    .row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    input[type=text],input[type=password],select{width:100%;min-height:32px;padding:4px 10px;background:${theme.inputBg};color:${theme.fg};border:1px solid ${theme.ctrlBorder};border-radius:${theme.ctrlRadius};font:inherit;letter-spacing:0}
    select{padding-inline:8px;cursor:pointer}
    @media(hover:hover){select:enabled:hover{border-color:${theme.fg}}}
    select:enabled:active{background:${theme.ctrlHover}}
    select:disabled{color:${theme.muted};cursor:default}
    .cli-row{grid-template-columns:minmax(0,2fr) minmax(100px,1fr)}
    #cli-status{color:${theme.muted};font-size:12px}
    #dialog:lang(fa) :is(.cli-row label,#quota,#quota small,#cli-status){font-size:15px;line-height:1.6;letter-spacing:0}
    @media(max-width:420px){.cli-row{grid-template-columns:minmax(0,1fr)}}
    #quota{display:grid;gap:8px;border-block-start:1px solid ${theme.barBorder};padding-block:12px 4px;overflow-wrap:anywhere}
    #quota bdi{font-variant-numeric:tabular-nums}
    #quota h3{margin:0;font-size:14px;font-weight:600}
    #quota-metrics,#quota-compare{display:grid;gap:8px}
    #quota-compare>div{display:grid;gap:4px}
    #quota-compare i{display:block;height:4px;border-radius:2px;background:${theme.muted}}
    #quota-compare .optimized i{background:${theme.onBg}}
    #quota-net{font-weight:550;color:${theme.onBg}}
    #trial-actions{border-block-start:1px solid ${theme.barBorder};padding-top:12px;margin-top:4px}
    #trial-status:empty{display:none}
    input::placeholder{color:${theme.muted};opacity:1}
    .seg{display:flex;flex-wrap:wrap;gap:4px}
    .seg button{min-height:28px;padding:2px 9px;font-size:12px}
    .seg button[aria-checked=true]{background:${theme.onBg};color:${theme.onFg};border-color:${theme.onBg};font-weight:500}
    .prov-card{padding:10px;border:1px solid ${theme.barBorder};border-radius:10px;background:${theme.ctrlBg};display:flex;flex-direction:column;gap:8px}
    .prov-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:500}
    .pill-ok{font-size:11px;color:${theme.onFg};background:${theme.onBg};padding:1px 7px;border-radius:999px;font-weight:500}
    .chk-row{display:inline-flex;align-items:center;gap:8px;cursor:pointer;user-select:none}
    .chk-row input{accent-color:${theme.onBg};width:15px;height:15px;margin:0;cursor:pointer}
    .custom-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border:1px solid ${theme.barBorder};border-radius:8px;background:${theme.ctrlBg}}
    .custom-meta{min-width:0;display:flex;flex-direction:column}
    .custom-meta small{color:${theme.muted};font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .btn-primary{background:${theme.onBg};color:${theme.onFg};border-color:${theme.onBg};font-weight:500}
    @media (hover:hover){.btn-primary:not(:disabled):hover{background:${theme.onBg};border-color:${theme.fg}}}
    .btn-sm{min-height:26px;padding:2px 8px;font-size:12px}
    .dlg-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:12px 16px;border-top:1px solid ${theme.barBorder}}
    .dlg-msg{font-size:12px;color:${theme.muted};overflow-wrap:anywhere}
    .dlg-msg.err{color:${theme.danger}}
  </style>
  <div id="backdrop" class="backdrop" hidden>
    <div id="dialog" class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title" lang="en" dir="ltr">
      <div class="dlg-head">
        <h2 id="dlg-title"></h2>
        <button id="usage-open" type="button" aria-controls="usage"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 2v12h12M5 10l3-4 3 2 3-5"/></svg><span></span></button>
        <button id="dlg-close" class="icon-btn" type="button"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
      </div>
      <div class="dlg-body" id="usage" hidden>
        <div class="row">
          <div class="seg" id="usage-period"><button type="button" data-days="7"></button><button type="button" data-days="30"></button><button type="button" data-days="90"></button></div>
          <button type="button" class="icon-btn" id="usage-refresh"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 6A5.7 5.7 0 1 0 13 11M13.5 2v4h-4"/></svg></button>
        </div>
        <div id="usage-status" role="status"></div>
        <div id="usage-data" hidden>
          <div id="usage-summary"></div>
          <div id="usage-chart">
            <svg id="usage-plot" aria-hidden="true"></svg>
            <input id="usage-day" type="range" min="0" step="1">
            <div id="usage-axis" aria-hidden="true"></div>
          </div>
          <div id="usage-detail" class="row"><time></time><span></span><span></span></div>
          <div id="usage-breakdown"></div>
          <small id="usage-note"></small>
        </div>
        <section id="quota" hidden aria-labelledby="quota-label">
          <div class="row"><h3 id="quota-label"></h3><bdi id="quota-model" dir="ltr"></bdi></div>
          <small id="quota-balance"></small>
          <div id="quota-metrics"></div>
          <small id="quota-samples"></small>
          <small id="quota-hint"></small>
          <div class="row" id="trial-actions"><h3 id="trial-title"></h3><button type="button" id="trial-run"></button></div>
          <small id="trial-status" role="status"></small>
          <div id="quota-compare"></div>
          <div class="row" id="quota-net"></div>
          <small id="trial-info"></small>
        </section>
      </div>
      <div class="dlg-body" id="settings-body">
        <div class="group">
          <h3 id="sec-lang" class="group-title"></h3>
          <div class="field"><label id="lbl-ui-lang"></label>
            <div id="seg-ui-lang" class="seg" role="radiogroup" aria-labelledby="lbl-ui-lang">
              <button type="button" role="radio" data-val="en" aria-checked="true">English</button>
              <button type="button" role="radio" data-val="zh" aria-checked="false">中文</button>
              <button type="button" role="radio" data-val="fa" aria-checked="false">فارسی</button>
              <button type="button" role="radio" data-val="es" aria-checked="false">Español</button>
            </div>
          </div>
          <div class="field"><label id="lbl-chat-lang" for="custom-lang"></label>
            <div id="seg-chat-lang" class="seg" role="radiogroup" aria-labelledby="lbl-chat-lang">
              <button type="button" role="radio" data-val="fa" aria-checked="true">فارسی</button>
              <button type="button" role="radio" data-val="zh" aria-checked="false">中文</button>
              <button type="button" role="radio" data-val="es" aria-checked="false">Español</button>
            </div>
            <input id="custom-lang" type="text" maxlength="32" autocomplete="off">
          </div>
          <label class="chk-row"><input id="review" type="checkbox"><span id="lbl-review"></span></label>
          <label class="chk-row"><input id="reply-en" type="checkbox"><span id="lbl-reply-en"></span></label>
          <label class="chk-row"><input id="block-sensitive" type="checkbox" checked><span id="lbl-block-sensitive"></span></label>
        </div>
        <div class="group">
          <h3 id="sec-keys" class="group-title"></h3>
          <div class="prov-card">
            <div class="prov-head"><span>OpenRouter</span><span id="or-badge" class="pill-ok" hidden></span></div>
            <div class="grid2">
              <div class="field"><input id="key-or" type="password" dir="ltr" autocomplete="off"></div>
              <div class="field"><input id="mod-or" type="text" dir="ltr"></div>
            </div>
            <div class="row"><button id="clr-or" class="btn-sm" type="button" hidden></button></div>
          </div>
          <div class="prov-card">
            <div class="prov-head"><span>NVIDIA Build</span><span id="nv-badge" class="pill-ok" hidden></span></div>
            <div class="grid2">
              <div class="field"><input id="key-nv" type="password" dir="ltr" autocomplete="off"></div>
              <div class="field"><input id="mod-nv" type="text" dir="ltr"></div>
            </div>
            <div class="row"><button id="clr-nv" class="btn-sm" type="button" hidden></button></div>
          </div>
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
        </div>
        <div class="group">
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
        <div class="row">
          <button id="dlg-save" class="btn-primary" type="button"></button>
          <button id="dlg-test" type="button"></button>
        </div>
        <span id="dlg-msg" class="dlg-msg" role="status"></span>
      </div>
    </div>
  </div>`
  document.body?.append(modalHost)

  const $ = sel => ui.querySelector(sel) || modalUi.querySelector(sel)
  const bar = $('section.bar'), collapse = $('#collapse'), miniBusy = $('#mini-busy')
  const power = $('#power'), provider = $('#provider'), mode = $('#mode'), view = $('#show'), last = $('#last')
  const restore = $('#restore'), settingsBtn = $('#settings'), status = $('#status')
  const backdrop = $('#backdrop'), dialog = $('#dialog'), review = $('#review'), replyEn = $('#reply-en'), blockSensitive = $('#block-sensitive')
  const segUiLang = $('#seg-ui-lang'), segChatLang = $('#seg-chat-lang'), customLang = $('#custom-lang')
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
    let val = group.querySelector('[aria-checked=true]')?.dataset.val || ''
    const btns = [...group.querySelectorAll('button[role=radio]')]
    const sync = () => { for (const b of btns) b.setAttribute('aria-checked', String(b.dataset.val === val)) }
    for (const b of btns) b.onclick = e => { e.stopPropagation(); val = b.dataset.val; sync(); onPick?.(val) }
    Object.defineProperty(group, 'value', {get: () => val, set: v => { val = btns.some(b => b.dataset.val === v) ? v : ''; sync() }})
    return group
  }
  const selUiLang = setupSeg(segUiLang)
  const selChatLang = setupSeg(segChatLang, () => { customLang.value = '' })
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

  const layers = new Map()
  const owned = new WeakSet()
  const events = new AbortController()
  const options = {capture: true, signal: events.signal}

  // Custom accessible upward-opening popovers avoid Electron's native <select> blur-close bug in Antigravity.
  const menus = []
  function setupDropdown(btn, itemsFn, initialVal, onSelect) {
    const wrap = btn.parentElement
    const menu = wrap.querySelector('.dd-menu')
    const label = btn.querySelector('.dd-label')
    let current = initialVal
    let items = itemsFn()

    function close() {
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
      label.textContent = item.label
      btn.title = item.title || item.label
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
        opt.title = item.title || item.label
        const span = document.createElement('span')
        span.textContent = item.label
        opt.append(span)
        if (item.meta) {
          const small = document.createElement('small')
          small.textContent = item.meta
          opt.append(small)
        }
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
    btn.onclick = e => {
      e.stopPropagation()
      if (btn.disabled) return
      const opening = menu.hidden
      closeOthers()
      menu.hidden = !opening
      btn.setAttribute('aria-expanded', String(opening))
    }
    wrap.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !menu.hidden) {
        e.preventDefault(); e.stopPropagation(); close(); btn.focus(); return
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation()
        const opts = [...menu.children]
        if (menu.hidden) {
          if (btn.disabled) return
          closeOthers()
          menu.hidden = false
          btn.setAttribute('aria-expanded', 'true')
          const curOpt = opts.find(o => o.dataset.value === current) || opts[0]
          curOpt?.focus()
          return
        }
        const idx = opts.indexOf(ui.activeElement)
        const nextIdx = idx < 0 ? 0 : (idx + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length
        opts[nextIdx]?.focus()
      }
    })
    wrap.addEventListener('focusout', e => {
      if (!menu.hidden && !wrap.contains(e.relatedTarget)) close()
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
    if (!e.composedPath().includes(host)) for (const close of menus) close()
  }, {capture: true, signal: events.signal})
  ui.addEventListener('pointerdown', e => {
    if (!e.target.closest?.('.dd')) for (const close of menus) close()
  }, {signal: events.signal})

  const providerItems = () => Object.entries(providerMap).map(([name, model]) => ({
    value: name,
    label: name,
    meta: model.split('/').at(-1).slice(0, 14),
    title: name === 'Codex' && providerInfo.efforts?.Codex ? model + ' · ' + providerInfo.efforts.Codex : model,
  }))
  const modeItems = () => [
    {value: 'smart', label: tr('smart'), title: tr('smartTip')},
    {value: 'auto', label: tr('auto'), title: tr('autoTip')},
    {value: 'manual', label: tr('manual'), title: tr('manualTip')},
  ]

  function restoreEnglish(el) {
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
  let on = false, collapsed = false, sending = false, replay = false, generation = 0, seq = 0, storeSeq = 0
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
    postStore({type: 'save', appState: {on, provider: provider.value, mode: mode.value, review: review.checked, replyEn: replyEn.checked, blockSensitive: blockSensitive.checked, collapsed, uiLang, targetLang}})
  }

  setupDropdown(provider, providerItems, t3 ? 'Codex' : 'Antigravity', () => {
    saveAppState()
    render()
    pump()
  })
  setupDropdown(mode, modeItems, 'smart', () => {
    unfinished.clear()
    choices.clear()
    showAll = mode.value === 'auto'
    saveAppState()
    saveView(thread)
    for (const r of rows.values()) {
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
          if (!cache.has(k)) seed.push([ld, src, val])
          remember(k, val)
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
    if (typeof initial.appState.collapsed === 'boolean') collapsed = initial.appState.collapsed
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
  let draftCustom = []
  let clearedKeys = new Set()

  function renderCustomList() {
    customListEl.replaceChildren()
    for (const [idx, item] of draftCustom.entries()) {
      const row = document.createElement('div')
      row.className = 'custom-item'
      const meta = document.createElement('div')
      meta.className = 'custom-meta'
      const title = document.createElement('span')
      title.textContent = `${item.name} · ${item.model}`
      const sub = document.createElement('small')
      sub.dir = 'ltr'
      sub.textContent = item.url + (item.hasKey || item.newKey ? ' · key set' : '')
      meta.append(title, sub)
      const rm = document.createElement('button')
      rm.type = 'button'
      rm.className = 'btn-sm'
      rm.textContent = tr('remove')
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
    provider.setAttribute('aria-label', tr('providerAria'))
    mode.setAttribute('aria-label', tr('modeAria'))
    mode.rebuild()
    last.title = tr('lastBtn')
    last.setAttribute('aria-label', tr('lastBtn'))
    restore.title = tr('restoreBtn')
    restore.setAttribute('aria-label', tr('restoreBtn'))
    settingsBtn.title = tr('settings')
    settingsBtn.setAttribute('aria-label', tr('settings'))
    usageView(false)
    dlgClose.title = tr('close')
    dlgClose.setAttribute('aria-label', tr('close'))
    $('#sec-lang').textContent = tr('secLang')
    $('#lbl-ui-lang').textContent = tr('uiLang')
    $('#lbl-chat-lang').textContent = tr('chatLang')
    customLang.placeholder = tr('customLangPh')
    $('#lbl-review').textContent = tr('reviewDraft')
    $('#lbl-reply-en').textContent = tr('replyInEn')
    $('#lbl-block-sensitive').textContent = tr('blockSensitive')
    $('#sec-keys').textContent = tr('secKeys')
    $('#sec-cli').textContent = tr('secCli')
    $('#sec-custom').textContent = tr('secCustom')
    clrOr.textContent = clrNv.textContent = tr('clearKey')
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
    cAdd.textContent = tr('addCustom')
    dlgSave.textContent = tr('saveBtn')
    dlgTest.textContent = tr('testBtn')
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
    status.textContent = !cliData ? tr('loading') : cliFields.some(([n]) => !Object.keys(cliData.catalog?.[n] || {}).length) ? tr('manualModel') : ''
    status.hidden = !status.textContent
  }

  function syncSettingsFields() {
    const bm = providerInfo.builtinModels || providerMap
    const hk = providerInfo.hasKeys || {}
    keyOr.value = ''
    keyOr.placeholder = hk.OpenRouter ? tr('keySaved') : tr('keyPlaceholder')
    orBadge.hidden = !hk.OpenRouter
    orBadge.textContent = hk.OpenRouter ? '✓' : ''
    clrOr.hidden = !hk.OpenRouter
    modOr.value = bm.OpenRouter || 'openrouter/free'
    keyNv.value = ''
    keyNv.placeholder = hk.NVIDIA ? tr('keySaved') : tr('keyPlaceholder')
    nvBadge.hidden = !hk.NVIDIA
    nvBadge.textContent = hk.NVIDIA ? '✓' : ''
    clrNv.hidden = !hk.NVIDIA
    modNv.value = bm.NVIDIA || 'qwen/qwen4-35b-a3b'
    populateCli()
    draftCustom = (providerInfo.custom || []).map(c => ({...c}))
    renderCustomList()
  }

  const usagePanel = $('#usage'), usageButton = $('#usage-open'), refresh = $('#usage-refresh')
  const scrub = $('#usage-day'), plot = $('#usage-plot'), usageStatus = $('#usage-status')
  let historyData, period = 7, usageRequest = 0
  let trialPending = false, trialArmed = false, trialError = false

  function drawQuota(locale, number) {
    const q = historyData?.quota, stats = q?.periods?.[period]
    $('#quota').hidden = !q || provider.value !== 'Antigravity'
    if ($('#quota').hidden) return
    const percent = new Intl.NumberFormat(locale, {style:'percent', maximumSignificantDigits:3}).format
    const pct = points => percent(points / 100)
    const metric = (label, amount) => '<div class="row"><span>' + tr(label) + '</span><bdi dir="ltr">' + pct(amount) + '</bdi></div>'
    $('#quota-label').textContent = tr('weekly')
    $('#quota-model').textContent = q.model + (q.effort && !q.model.endsWith('-' + q.effort) ? ' · ' + q.effort : '')
    const at = q.meter && new Intl.DateTimeFormat(locale, {dateStyle:'short',timeStyle:'short'}).format(q.meter.at * 1000)
    const isolated = text => {
      const bdi = document.createElement('bdi')
      bdi.dir = 'ltr'
      bdi.textContent = text
      return bdi
    }
    if (q.meter) $('#quota-balance').replaceChildren(isolated(q.meter.group), ' · ', isolated(percent(q.meter.remaining)), ' ', tr('remaining'), ' · ', at)
    $('#quota-balance').hidden = !q.meter
    const ready = stats?.perCall > 0
    $('#quota-metrics').innerHTML = ready ? metric('used', stats.total) + metric('perCall', stats.perCall) + metric('workday', stats.hours11) : ''
    $('#quota-samples').textContent = stats ? [tr('windows') + ' ' + number(stats.windows), tr('idle') + ' ' + number(stats.idle),
      tr('measured') + ' ' + number(stats.measured) + '/' + number(stats.calls)].join(' · ') : ''
    if (ready) $('#quota-hint').replaceChildren(tr('confidence') + '  ', isolated(pct(stats.low) + ' – ' + pct(stats.high)))
    else $('#quota-hint').textContent = !q.available || q.error ? tr('offMeter') : on ? tr('collecting') : tr('paused')
    const compare = stats?.comparison, busy = trialPending || q.running
    $('#trial-title').textContent = tr('trial')
    $('#trial-run').disabled = !!busy || !q.available
    $('#trial-run').textContent = tr(trialArmed ? 'confirmTrial' : 'runTrial')
    $('#trial-status').textContent = busy ? tr('running') : trialError ? tr('trialError') : ''
    $('#trial-info').textContent = (compare ? tr('trials') + ' ' + number(compare.count) + ' · ' : '') +
      (compare?.count === 1 && !trialArmed ? tr('trialLimit') : tr('trialHint'))
    $('#quota-net').hidden = $('#quota-compare').hidden = !compare
    if (!compare) return
    const entries = [['directFa',compare.fa],['directEn',compare.en],['previous',compare.en + compare.previous],
      ['updated',compare.en + compare.updated],['localHit',compare.en + compare.cache]]
    const peak = Math.max(...entries.map(([,v]) => v))
    $('#quota-compare').innerHTML = entries.map(([label, amount]) =>
      '<div class="' + (label === 'updated' ? 'optimized' : '') + '">' + metric(label, amount) +
      '<i aria-hidden="true" style="width:' + (amount * 100 / peak) + '%"></i></div>').join('')
    $('#quota-net').replaceChildren(tr(compare.net < 0 ? 'netExtra' : 'netSaved'), isolated(pct(Math.abs(compare.net))), tr('vsFa'))
  }

  $('#trial-run').onclick = async () => {
    if (trialPending || !historyData?.quota) return
    trialError = false
    if (!trialArmed) {
      trialArmed = true
      $('#trial-run').textContent = tr('confirmTrial')
      $('#trial-info').textContent = tr('trialHint')
      $('#trial-run').focus()
      return
    }
    trialArmed = false
    trialPending = true
    const {model, effort} = historyData.quota
    $('#trial-run').disabled = true
    $('#trial-status').textContent = tr('running')
    const result = await callStore({type: 'benchmark', selection: [model, effort || '']}, 1200000)
    trialPending = false
    trialError = !result.ok
    if (!backdrop.hidden && !usagePanel.hidden) await loadUsage()
  }

  function usageView(open) {
    usagePanel.hidden = !open
    $('#settings-body').hidden = $('.dlg-foot').hidden = open
    $('#dlg-title').textContent = tr(open ? 'usage' : 'settingsTitle')
    $('#usage-open span').textContent = tr(open ? 'settings' : 'usage')
    $('#usage-open svg').style.display = open ? 'none' : ''
    usageButton.setAttribute('aria-expanded', String(open))
    trialArmed = false
    usageRequest++
    if (open) loadUsage()
  }

  async function loadUsage() {
    const request = ++usageRequest
    trialArmed = false
    historyData = null
    refresh.disabled = true
    refresh.title = tr('refresh')
    refresh.setAttribute('aria-label', refresh.title)
    scrub.setAttribute('aria-label', tr('day'))
    $('#usage-note').textContent = tr('usageNote')
    usageStatus.textContent = tr('loading')
    drawUsage()
    const result = await callStore({type: 'usage'}, 5000)
    if (request !== usageRequest) return
    refresh.disabled = false
    if (result.ok && Array.isArray(result.days)) historyData = result
    else usageStatus.textContent = tr('unavailable')
    drawUsage()
  }

  function drawUsage() {
    const locale = uiLang === 'fa' ? 'fa-IR' : uiLang
    const number = new Intl.NumberFormat(locale).format
    drawQuota(locale, number)
    for (const button of $('#usage-period').children) {
      button.textContent = number(+button.dataset.days) + ' ' + tr('days')
      button.setAttribute('aria-pressed', String(+button.dataset.days === period))
    }
    const rows = new Map(historyData?.days.map(d => [d.day, d]))
    const end = historyData && Date.parse(historyData.today + 'T12:00Z')
    const days = historyData ? Array.from({length: period}, (_, i) => {
      const date = new Date(end - (period - 1 - i) * 86400000)
      return {date, row: rows.get(date.toISOString().slice(0, 10))}
    }) : []
    const last = days.findLastIndex(d => d.row)
    $('#usage-data').hidden = last < 0
    usageStatus.hidden = last >= 0
    if (last < 0) {
      if (historyData) usageStatus.textContent = tr('empty')
      return
    }
    // The bridge already chose the local date. Keep the calendar day stable across time zones.
    const dateFormat = new Intl.DateTimeFormat(locale, {month:'short', day:'numeric', timeZone:'UTC'}).format
    const sum = key => days.reduce((n, d) => n + (d.row?.[key] || 0), 0)
    const tokens = sum('tokens'), input = tokens - sum('output'), cached = sum('cached')
    const count = n => tokens ? number(n) : '—'
    const share = input ? (cached / input).toLocaleString(locale, {style:'percent', maximumFractionDigits:1}) : '—'
    const metric = (label, value) => '<div><small>' + tr(label) + '</small><bdi>' + value + '</bdi></div>'
    $('#usage-summary').innerHTML = metric('tokens', count(tokens)) + metric('share', share) + metric('calls', number(sum('calls')))
    $('#usage-breakdown').innerHTML = metric('fresh', count(input - cached)) + metric('cached', count(cached)) + metric('output', count(sum('output')))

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
    for (const [key, color] of [['tokens', theme.onBg], ['cached', '#b6baff']]) {
      svg += `<g stroke="${color}" stroke-width="2" fill="${color}">`
      days.forEach(({row}, i) => {
        if (!row?.tokens) return
        const prev = days[i - 1]?.row
        if (prev?.tokens) svg += `<line x1="${x(i-1)}" y1="${y(prev[key])}" x2="${x(i)}" y2="${y(row[key])}" ${key === 'cached' ? 'stroke-dasharray="4 3"' : ''}/>`
        if (period === 7 || !prev?.tokens || !days[i+1]?.row?.tokens) svg += `<circle cx="${x(i)}" cy="${y(row[key])}" r="2"/>`
      })
      svg += `<circle id="point-${key}" fill="${theme.barBg}" r="4"/></g>`
    }
    plot.innerHTML = svg
    $('#usage-axis').innerHTML = [0, Math.floor((period-1)/2), period-1].map(i => '<bdi>' + dateFormat(days[i].date) + '</bdi>').join('')
    scrub.max = period - 1
    scrub.value = last
    scrub.oninput = () => {
      const i = +scrub.value, {date} = days[i]
      const row = days[i].row?.tokens ? days[i].row : null
      const cursor = $('#day-cursor')
      cursor.setAttribute('x1', x(i))
      cursor.setAttribute('x2', x(i))
      $('#usage-detail time').textContent = dateFormat(date) + (row ? '' : ' · ' + tr('gap'))
      for (const key of ['tokens', 'cached']) {
        const point = $('#point-' + key)
        point.style.display = row ? '' : 'none'
        point.setAttribute('cx', x(i))
        point.setAttribute('cy', y(row?.[key] || 0))
        const label = $(key === 'tokens' ? '#usage-detail span' : '#usage-detail span:last-child')
        label.textContent = tr(key) + ' ' + (row ? number(row[key]) : '—')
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
  for (const button of $('#usage-period').children) {
    button.onclick = () => { period = +button.dataset.days; drawUsage() }
  }
  usageButton.onclick = () => usageView(usagePanel.hidden)
  refresh.onclick = loadUsage

  function openSettings() {
    for (const close of menus) close()
    if (!modalHost.isConnected) document.body?.append(modalHost)
    selUiLang.value = uiLang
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
    const request = ++cliRequest
    callStore({type: 'cliOptions'}, 25000).then(data => {
      if (request !== cliRequest || backdrop.hidden) return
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
    dlgMsg.className = 'dlg-msg'
    dlgMsg.textContent = cacheTotal ? `${tr('cacheInfo')}: ${cacheTotal}` : ''
    backdrop.hidden = false
    const firstFocus = selUiLang.querySelector('[aria-checked=true]') || dlgClose
    firstFocus.focus()
  }

  function closeSettings() {
    if (backdrop.hidden) return
    backdrop.hidden = true
    usageView(false)
    keyOr.value = keyNv.value = cKey.value = ''
    draftCustom = []
    settingsBtn.focus()
  }

  settingsBtn.onclick = e => { e.stopPropagation(); openSettings() }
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
        const focusables = [...dialog.querySelectorAll(':is(button,input,select):not([hidden]):not(:disabled)')]
          .filter(el => el.getClientRects().length)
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
    draftCustom.push({name, url, model, hasKey: !!newKey, newKey})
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
    const customPayload = draftCustom.map(({name, url, model}) => ({name, url, model}))
    const efforts = {Codex: $('#effort-cdx').value, Antigravity: $('#effort-agy').value}
    for (const [name] of cliFields) {
      if (!cliEdited.has(name)) { delete builtinModels[name]; delete efforts[name] }
      else if (!builtinModels[name]) {
        dlgMsg.className = 'dlg-msg err'
        dlgMsg.textContent = tr('errModel')
        return
      }
    }
    dlgSave.disabled = true
    let res
    try { res = await callStore({type: 'saveConfig', builtinModels, efforts, custom: customPayload, keys: keysPayload}) }
    finally { dlgSave.disabled = false }
    if (!res.ok || !res.providers) {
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
    if (removedActive || prevTarget !== targetLang) { reset(true); tick() }
    else render()
    dlgMsg.className = 'dlg-msg'
    dlgMsg.textContent = tr('savedOk')
  }
  dlgTest.onclick = async () => {
    const activeProv = provider.value
    dlgTest.disabled = true
    dlgMsg.className = 'dlg-msg'
    dlgMsg.textContent = `${tr('testing')} (${activeProv})`
    const res = await callStore({type: 'testProvider', provider: activeProv, targetLang}, 55000)
    dlgTest.disabled = false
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
  collapse.onclick = () => {
    collapsed = !collapsed
    if (collapsed) for (const close of menus) close()
    saveAppState()
    render()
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
  function lookupDisk(sources) {
    if (typeof globalThis.chatStore !== 'function' || !sources.length) return Promise.resolve({})
    const batch = sources.filter(s => !lookedUp.has(targetLang + '|' + s)).slice(0, 200)
    if (!batch.length) return Promise.resolve({})
    for (const s of batch) lookedUp.add(targetLang + '|' + s)
    if (lookedUp.size > 8000) lookedUp.clear()
    return new Promise(resolve => {
      const id = ++storeSeq
      const timer = setTimeout(() => {
        storePending.delete(id)
        for (const s of batch) lookedUp.delete(targetLang + '|' + s)
        resolve({})
      }, 2500)
      storePending.set(id, found => {
        clearTimeout(timer)
        resolve(found && typeof found === 'object' && found.ok !== false ? found : {})
      })
      postStore({type: 'lookup', id, dir: targetLang, sources: batch})
    })
  }

  function render() {
    bar.classList.toggle('collapsed', collapsed)
    bar.dataset.on = String(on)
    collapse.setAttribute('aria-expanded', String(!collapsed))
    const cLabel = collapsed ? tr('expand') : tr('collapse')
    collapse.title = cLabel
    collapse.setAttribute('aria-label', cLabel)
    miniBusy.hidden = !(collapsed && on && (sending || running?.epoch === generation))
    miniBusy.querySelector('.mini-label').textContent = tr(pendingSend?.destination ? 'switchPending' : 'translating')
    power.textContent = on ? tr('on') : tr('off')
    power.setAttribute('aria-pressed', String(on))
    provider.disabled = sending
    if (sending) for (const close of menus) close()
    view.hidden = !on
    last.hidden = !on || mode.value !== 'manual'
    const allRows = [...rows.values()]
    view.disabled = !allRows.length
    const anyVisible = allRows.some(r => r.visible && (r.state === 'ready' || r.state === 'queued' || r.state === 'busy'))
    const showLabel = anyVisible ? tr('showOrigAll') : tr('showAll')
    view.title = showLabel
    view.setAttribute('aria-label', showLabel)
    view.setAttribute('aria-pressed', String(anyVisible))
    const showIcon = anyVisible ? 'eyeOff' : 'eye'
    if (view.dataset.icon !== showIcon) { view.innerHTML = ICONS[showIcon]; view.dataset.icon = showIcon }
    restore.hidden = !draft || sending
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

  function reset(keepView = false) {
    generation++
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = null }
    if (!sending && draft?.valid && draft.el.isConnected && read(draft.el) === draft.after) {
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
      auth: 'errAuth', url: 'errUrl', model: 'errModel',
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
    const allRows = [...rows.values()]
    const revealing = !allRows.some(r => r.visible && (r.state === 'ready' || r.state === 'queued' || r.state === 'busy'))
    showAll = mode.value === 'smart' ? false : revealing
    choices.clear()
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
  const agSkip = 'details,[data-testid=worked-for-collapsible],[data-testid=turn-cards-container],[data-chat-fa]'

  function messages() {
    const scope = activeBox?.closest('[data-chat-column]') || document
    const nodes = []
    for (const container of scope.querySelectorAll(reply)) {
      if (!container.getClientRects().length) continue
      const steps = t3 ? [] : [...container.querySelectorAll('[data-step-index]')]
      if (steps.length) {
        for (const step of steps) {
          for (const body of step.querySelectorAll('.text-base.leading-relaxed.select-text')) {
            if (body.closest('[data-step-index]') === step && body.getClientRects().length && !body.closest(agSkip)) {
              nodes.push(body)
            }
          }
        }
      } else if (t3 || [...container.querySelectorAll(agBody)].some(b => b.getClientRects().length && !b.closest(agSkip))) {
        nodes.push(container)
      }
    }
    return nodes
  }

  function stripNonProse(text) {
    return text
      .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`/g, ' ')
      .replace(/(?:https?|file|command|vscode|t3code):\S+/g, ' ')
      .replace(/[A-Za-z]:[\\/][\w./\\-]+|(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+/g, ' ')
      .replace(/⟦[PSEB]⟧|«[^»]+»/g, ' ')
  }

  function isSpanishText(clean) {
    const esStops = (clean.match(esStop) || []).length
    if (!esStops) return false
    const enStops = (clean.match(enStop) || []).length
    const score = esStops + (esAccent.test(clean) ? 1 : 0)
    return score >= 2 && score > enStops
  }

  function isAlreadyTarget(text, langCode = targetLang) {
    const clean = text.replace(/⟦[PSEB]⟧|«[^»]+»/g, '')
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
    const bodySel = t3 ? '.chat-markdown' : agBody
    const markdown = node.matches(bodySel) ? null : node.querySelector(bodySel)
    return Array.from(node.querySelectorAll(prose)).filter(el =>
      (!markdown || el.closest(bodySel)) && (layers.has(el) || el.getClientRects().length) &&
      !el.closest(special + ',[data-chat-fa],details:not([open]),[data-testid=worked-for-collapsible],[data-testid=turn-cards-container]') &&
      !node.contains(el.parentElement.closest(prose)) && el.textContent.trim() && !hasMarkerText(el))
  }

  function answer(node) {
    const blocks = proseParts(node).map(encode).filter(b => !isAlreadyTarget(b.text, targetLang))
    if (!blocks.length) return null
    return {node, blocks, text: blocks.map(b => b.text).join('\n⟦P⟧\n')}
  }

  // Only marker positions come back from the translator. Markup comes from the original message.
  function encode(el) {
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
            node.matches('a') && (/^(?:command|file|vscode|t3code):/i.test(node.protocol) || /^(?:https?:\/\/|www\.|[/@])/.test(node.textContent.trim()))) {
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

  function makeLayer({el, runs, anchors, text}, value) {
    const marks = s => (s.match(/⟦[SEB]⟧/g) || []).join('')
    if (!value.replace(/⟦[SEB]⟧/g, '').trim() || marks(text) !== marks(value)) throw new Error('tokens')
    const isRtl = isRtlLang(targetLang)
    const items = []
    const chunks = value.split(/⟦[SEB]⟧/)
    const openPunct = /^[\s.,،؛:؟!)\]»"'。，；：！？]/
    const closePunct = /[\s(\[«"'（【]$/
    chunks.forEach((chunk, i) => {
      const nodes = runs[i]
      if (!nodes && !chunk.trim()) return
      const inline = el.childElementCount > 0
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
        el.style.setProperty('text-align', 'right', 'important')
        el.style.letterSpacing = '0'
        el.style.lineHeight = /^H[1-6]$/.test(el.tagName) ? '1.4' : '1.75'
        for (const child of el.querySelectorAll('pre,code,kbd,samp,a,[data-mention],.katex,.mermaid,math,mjx-container')) {
          if (child.hasAttribute('data-chat-fa') || child.hasAttribute('data-chat-bidi')) continue
          child.dataset.chatBidi = '1'
          child.dataset.chatBidiDir = child.getAttribute('dir') || ''
          child.dataset.chatBidiStyle = child.style.unicodeBidi || ''
          child.style.unicodeBidi = 'isolate'
          const forceLtr = child.matches('pre,code,kbd,samp,[data-mention],.katex,.mermaid,math,mjx-container') ||
            (child.matches('a') && /^(?:https?:\/\/|www\.|[/@]|[A-Za-z]:[\\/])/.test(child.textContent.trim()))
          if (forceLtr && !child.getAttribute('dir')) child.dir = 'ltr'
          if (child.matches('pre')) {
            child.dataset.chatBidiAlign = child.style.textAlign || ''
            child.dataset.chatBidiLh = child.style.lineHeight || ''
            child.style.textAlign = 'left'
            child.style.lineHeight = 'normal'
          }
        }
      }
      for (const item of entry.items) {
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
            if (layer) item.wraps[0].after(layer)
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
      else entry.html = el.innerHTML
    }
    for (const node of touchedRows) syncContainers(node)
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
    row.button.title = row.error ? `${row.error} — ${label}` : label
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
    control.style.cssText = 'display:inline-flex;margin-top:6px'
    owned.add(control)
    const shadow = control.attachShadow({mode: 'closed'})
    shadow.innerHTML = `<style>
      button{position:relative;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;cursor:pointer;border:1px solid transparent;border-radius:${theme.ctrlRadius};background:transparent;color:${theme.muted};transition:background-color 140ms ease,border-color 140ms ease,color 140ms ease,transform 100ms ease}
      button svg{width:16px;height:16px;flex:none}
      @keyframes ct-spin{to{transform:rotate(360deg)}}
      button svg.spin{animation:ct-spin 900ms linear infinite}
      @media (prefers-reduced-motion:reduce){button svg.spin{animation:none}}
      button[data-state=ready]{color:${theme.chipFg}}
      button[data-state=ready][aria-pressed=false]::after{content:'';position:absolute;top:4px;inset-inline-end:4px;width:5px;height:5px;border-radius:9999px;background:${theme.onBg}}
      button[aria-pressed=true]{background:${theme.menuSelBg};border-color:${theme.onBg};color:${theme.fg}}
      button[data-state=failed]{color:${theme.danger}}
      @media (hover:hover){button:not(:disabled):hover{background:${theme.chipHover};border-color:${theme.chipBorder};color:${theme.fg}}button[aria-pressed=true]:not(:disabled):hover{background:${theme.menuSelBg};border-color:${theme.fg}}button[data-state=failed]:not(:disabled):hover{border-color:${theme.danger};color:${theme.danger}}}
      button:not(:disabled):active{transform:scale(.96)}
      button:focus-visible{outline:2px solid ${theme.focus};outline-offset:2px}
      button:disabled{opacity:.7;cursor:progress}
    </style><button type="button" aria-pressed="false"></button>`
    const button = shadow.querySelector('button')
    const manual = !!(resume && saved.manual)
    const defaultVisible = mode.value === 'smart' ? false : showAll
    const row = {
      node, id, key, text, button, control, fresh, manual,
      changed: Date.now(),
      visible: choices.get(id) ?? defaultVisible,
      state: manual || ((fresh || resume) && mode.value !== 'manual') ? 'queued' : 'idle',
    }
    rows.set(node, row)
    button.onclick = e => { e.stopPropagation(); toggle(row) }
    node.append(control)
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
      if (end < 1) throw new Error('size')
      pieces.push(text.slice(0, end))
      text = text.slice(end).trimStart()
    }
    return [...pieces, text]
  }

  function cachedValues(message, local = new Map()) {
    const values = []
    for (const block of message.blocks) {
      const pieces = sections(block.text).map(s => local.get(s) ?? cache.get(cacheKey(targetLang, s)))
      if (pieces.includes(undefined)) return null
      values.push(pieces.join(' '))
    }
    return values
  }

  function installLayers(row, current, values) {
    // A disk hit can finish while the provider request is in flight. Keep the first layer's original nodes.
    if (row.state === 'ready') return
    if (!values) throw new Error('incomplete')
    const translated = current.blocks.map((block, i) => makeLayer(block, values[i]))
    const isRtl = isRtlLang(targetLang)
    current.blocks.forEach(({el}, i) => {
      layers.set(el, {
        row, rtl: isRtl, items: translated[i], html: el.innerHTML,
        display: el.style.display, priority: el.style.getPropertyPriority('display'),
      })
    })
    row.state = 'ready'
    updateButton(row)
  }

  function restoreCached(row, message) {
    try {
      const cached = cachedValues(message)
      if (cached) { installLayers(row, message, cached); return true }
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

  const maxBatch = 16, maxBatchChars = 4500
  async function fillRows(batchRows) {
    const langNow = targetLang
    const local = new Map()
    const missing = []
    const seenParts = new Set()
    for (const row of batchRows) {
      for (const part of row.text.split('\n⟦P⟧\n').flatMap(sections)) {
        if (seenParts.has(part)) continue
        seenParts.add(part)
        const value = cache.get(cacheKey(langNow, part))
        if (value) local.set(part, value)
        else missing.push(part)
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
      while (missing.length && length + missing[0].length + 5 <= maxBatchChars && batch.length < maxBatch) {
        length += missing[0].length + 5
        batch.push(missing.shift())
      }
      const values = (await translate(langNow, batch.join('\n⟦P⟧\n'))).split('⟦P⟧')
      if (values.length !== batch.length) throw new Error('incomplete')
      for (const [i, part] of batch.entries()) {
        const value = values[i].trim()
        const plain = value.replace(/⟦.⟧/g, '').trim()
        if (!plain || marks(part) !== marks(value)) continue
        if (langNow === 'fa' && value !== part && !faRe.test(plain) && (part.match(/[a-z]{2,}/g) || []).length >= 3) continue
        if (langNow === 'zh' && value !== part && !zhRe.test(plain) && (part.match(/[a-z]{2,}/g) || []).length >= 3) continue
        local.set(part, value)
        remember(cacheKey(langNow, part), value)
      }
      if (batch.some(part => !local.has(part))) throw new Error('incomplete')
    }
    return local
  }

  async function pump() {
    if ((running && running.epoch === generation) || !on || sending) return
    const now = Date.now()
    const queuedRows = [...rows.values()].filter(r =>
      r.state === 'queued' && r.node.isConnected &&
      !r.node.closest('[aria-busy=true],[data-streaming=true]') && !r.node.querySelector('[data-streaming=true]'))
    const settleMs = r => (t3 && !r.final && !r.manual) ? 1100 : 650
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
    for (const c of candidates) {
      if (batchRows.length >= maxBatch || totalLen + 5 >= maxBatchChars) break
      if (c === primary || c.manual !== primary.manual || totalLen + c.text.length + 5 > maxBatchChars) continue
      batchRows.push(c)
      totalLen += c.text.length + 5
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
      for (const {row, node} of snapshots) {
        if (rows.get(node) !== row) continue
        const current = answer(node)
        if (current && restoreCached(row, current)) continue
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
    const row = rows.get(messages().filter(n => rows.has(n)).at(-1))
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
    await new Promise(r => setTimeout(r, 25))
    if (!selected() || read(el) !== before) return false
    try {
      const dt = new DataTransfer()
      dt.setData('text/plain', value)
      const prevented = !el.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: dt}))
      if (prevented) {
        if (value === before) return true
        // Real Lexical/editor intercepted paste; wait up to 150ms for async commit so we never double-paste.
        for (let i = 0; i < 6; i++) {
          await new Promise(r => setTimeout(r, 25))
          if (read(el) !== before) return true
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
  function isLabeledSendButton(btn) {
    if (!btn || btn.disabled) return false
    return /^(send|submit|queue|steer|ارسال|发送|enviar)(\b| |$)/i.test(btn.ariaLabel || btn.title || '') ||
      /^(?:input-)?(?:send|submit)(?:-message)?-button$/.test(btn.dataset.testid || '')
  }
  function isSendButton(btn) {
    if (!btn || btn.disabled) return false
    return isLabeledSendButton(btn) || btn.getAttribute('type') === 'submit'
  }
  function findSendButton(box) {
    if (!box) return null
    let fallback = null
    for (const b of box.querySelectorAll('button,[role=button]')) {
      if (host.contains(b) || b.disabled) continue
      if (isLabeledSendButton(b)) return b
      if (!fallback && b.getAttribute('type') === 'submit') fallback = b
    }
    return fallback
  }
  restore.onclick = async () => {
    if (!draft || sending || !draft.el.isConnected || read(draft.el) !== draft.after) return
    const snap = draft
    sending = true
    let ok = false
    try { ok = await replace(snap.el, snap.before, snap.widgets) }
    finally {
      sending = false
      if (ok) draft = null
      else status.textContent = tr('replaceFail')
      render()
    }
  }

  async function send(el, button, key) {
    const widgets = snapshotWidgets(el)
    const original = read(el)
    const before = widgets.length ? editableText(el).map(n => n.data) : original
    const source = widgets.length ? before.join('\n⟦P⟧\n') : before
    if (!source || (widgets.length && before.some(t => t.includes('⟦P⟧')))) return
    draft = null
    const epoch = generation, here = thread
    const job = pendingSend = {}
    sending = true
    render()
    status.textContent = tr('translatingMsg')
    try {
      const translatedPrompt = needsEnTranslation(source)
      const english = translatedPrompt ? await translate('en', source) : source
      if (epoch !== generation) return
      // Allow user to switch windows while translating — only abort if text was edited or thread changed.
      if (!el.isConnected || here !== threadKey() || original !== read(el) || !intact(el, widgets)) {
        status.textContent = tr('msgChanged')
        return
      }
      const addHint = replyEn.checked
      if (!translatedPrompt && !addHint) {
        status.textContent = ''
        lastSendAt = Date.now()
        replay = true
        const submitBtn = (button?.isConnected && !button.disabled && activeBox.contains(button)) ? button : findSendButton(activeBox)
        if (submitBtn && !key?.ctrlKey && !key?.metaKey) submitBtn.click()
        else el.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, ...key}))
        return
      }
      const hintLine = hint.trim()
      const alreadyHinted = s => s.includes(hintLine)
      let after = (!addHint || alreadyHinted(english)) ? english : english + hint
      if (widgets.length) {
        after = english.split('⟦P⟧')
        if (after.length !== before.length || after.some(t => !t.trim() || /^[/@]/.test(t.trim()))) throw new Error('tokens')
        after = after.map((t, i) => before[i].replace(/\S[\s\S]*\S|\S/, () => t.trim()))
        if (addHint && !alreadyHinted(after.join(' '))) after[after.length - 1] += ' ' + hintLine
      }
      const ok = await replace(el, after, widgets)
      if (epoch !== generation || !el.isConnected || here !== threadKey()) return
      const expected = normalize(widgets.length ? after.join(' ') : after)
      const currentText = () => widgets.length ? editableText(el).map(n => n.data).join(' ') : read(el)
      const replaced = currentText()
      const canSubmit = () => !(button?.isConnected && button.disabled || activeBox?.querySelector('button[type=submit]:disabled')) ||
        !!findSendButton(activeBox)
      await new Promise(resolve => setTimeout(resolve, 40))
      // File chips can already be empty at the first read. Verify their original signatures after hydration.
      for (let i = 0; i < 30 && epoch === generation && el.isConnected && here === threadKey() &&
          currentText() === replaced && (!intact(el, widgets) || !canSubmit()); i++) {
        await new Promise(resolve => setTimeout(resolve, 25))
      }
      if (epoch !== generation || !el.isConnected || here !== threadKey()) {
        if (epoch === generation) status.textContent = ''
        return
      }
      if (!activeBox?.contains(el) || !intact(el, widgets) || currentText() !== replaced) {
        status.textContent = tr('msgChanged')
        return
      }
      draft = {el, before, widgets, after: read(el), valid: ok && normalize(replaced) === expected}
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
      if (on && mode.value !== 'manual' && isChatThread(thread) && !isDraftRoute(thread)) postStore({type: 'watch', thread})
      lastSendAt = Date.now()
      replay = true
      const submitBtn = (button?.isConnected && !button.disabled && activeBox.contains(button)) ? button : findSendButton(activeBox)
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
      if (epoch === generation) { pendingSend = null; sending = false; render() }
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
    render()
  }
  for (const event of ['mousedown', 'click', 'keydown']) window.addEventListener(event, deferSwitch, options)

  function intercept(e) {
    if (!on || replay || host.contains(e.target) || !activeBox?.contains(e.target)) return
    const el = activeBox.querySelector(editor)
    if (!el) return
    let button
    if (e.type === 'keydown') {
      if (!el.contains(e.target) || e.key !== 'Enter' || e.shiftKey || e.altKey || e.isComposing || el.getAttribute('aria-expanded') === 'true' || el.hasAttribute('aria-activedescendant')) return
    } else if (e.type === 'click') {
      button = e.target.closest('button,[role=button]')
      if (!isSendButton(button)) return
    }
    const value = read(el)
    const hasWidget = !!el.querySelector(widget)
    const source = hasWidget ? editableText(el).map(n => n.data).join('\n⟦P⟧\n') : value
    if (!sending && (!value || (hasWidget ? !source : /^[/@]/.test(value)) ||
        (!replyEn.checked && !needsEnTranslation(source)) ||
        draft && draft.el === el && draft.after === value && draft.valid && intact(el, draft.widgets))) {
      if (!sending && value) {
        baseline = false
        lastSendAt = Date.now()
        if (tail && !seenIds.has(tail)) {
          seenIds.add(tail)
          if (isChatThread(thread) && !isDraftRoute(thread)) saveView(thread)
        }
        status.textContent = ''
        if (on && mode.value !== 'manual' && isChatThread(thread) && !isDraftRoute(thread)) postStore({type: 'watch', thread})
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
  function nodeKey(node, message) {
    if (node.dataset.messageId) return node.dataset.messageId
    const step = node.closest('[data-step-index]')
    if (step) {
      const base = step.dataset.stepIndex
      // Use stable DOM order across all prose bodies inside this step so revealing/hiding an earlier block never shifts IDs.
      const siblings = [...step.querySelectorAll('.text-base.leading-relaxed.select-text')].filter(b =>
        b.closest('[data-step-index]') === step && !b.closest('details,[data-testid=worked-for-collapsible],[data-testid=turn-cards-container],[data-chat-fa]'))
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
      if (prev && !prev.changedDOM && !prev.observer.takeRecords().length) return {node: n, fast: prev, id: prev.id}
      return {node: n, prev}
    })
    // Pre-compute message for hash-keyed nodes so keys/anchor/lastSeenIdx hash the exact same prose as seenIds/tail.
    const usedKeys = new Set()
    const keys = parsed.map(item => {
      if (item.fast && !usedKeys.has(item.id)) {
        usedKeys.add(item.id)
        return item.id
      }
      if (item.fast) item.fast = null
      const needsHash = !item.node.dataset.messageId && !item.node.closest('[data-step-index]')
      if (needsHash) item.preMsg = answer(item.node)
      const k = nodeKey(item.node, item.preMsg || null)
      usedKeys.add(k)
      return k
    })
    const anchor = keys.indexOf(tail)
    const lastSeenIdx = keys.findLastIndex(k => seenIds.has(k))
    const refAnchor = Math.max(anchor, lastSeenIdx)
    const hadNoSeen = seenIds.size === 0
    let dirty = false, sawNew = false, lastRenderedId = null, renderedCount = 0
    for (const row of rows.values()) {
      if (!active.has(row.node)) { forget(row); dirty = true }
    }
    parsed.forEach((item, i) => {
      const {node, fast, prev} = item
      if (fast) { lastRenderedId = item.id; renderedCount++; return }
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
      for (const el of node.querySelectorAll('[data-chat-display],[data-chat-dir]')) {
        if (!layers.has(el)) restoreEnglish(el)
      }
      syncContainers(node)
      const message = item.preMsg !== undefined ? item.preMsg : answer(node)
      const id = keys[i].startsWith('h:') && message ? 'h:' + hashText(message.text.slice(0, 120)) : keys[i]
      keys[i] = id
      if (prev && message && prev.text === message.text && prev.id === id && prev.control.isConnected &&
          (prev.state !== 'ready' || message.blocks.every(b => layers.get(b.el)?.html === b.el.innerHTML))) {
        lastRenderedId = id
        renderedCount++
        if (prev.visible && prev.state === 'ready') dirty = true
        return
      }
      if (prev) { forget(prev); refreshLayers(); dirty = true }
      if (!message) {
        if (!proseParts(node).length) { pendingEmpty.add(node); return }
        // Already in target language (e.g. Persian): never treat as empty streaming placeholder, and keep seenIds/tail accurate.
        pendingEmpty.delete(node)
        lastRenderedId = id
        renderedCount++
        if ((!knownThread && baseline) || (refAnchor >= 0 && i >= refAnchor) || seenIds.size === 0) {
          if (seenIds.has(id)) seenIds.delete(id)
          else sawNew = true
          seenIds.add(id)
        }
        return
      }
      const wasEmpty = pendingEmpty.has(node)
      pendingEmpty.delete(node)
      lastRenderedId = id
      renderedCount++
      const old = remembered.get(id)
      const unseenOnKnown = baseline && knownThread && (refAnchor >= 0 ? i > refAnchor : hadNoSeen) && !seenIds.has(id)
      const fresh = unseenOnKnown || (!baseline && (wasEmpty || !!prev || (old ? old !== message.text :
        (refAnchor >= 0 ? i > refAnchor : hadNoSeen))))
      const row = addRow(message, fresh, id)
      row.final = t3 ? node.classList.contains('pb-4') : i === nodes.length - 1
      if (unseenOnKnown && (row.final || i < nodes.length - 1)) row.changed = 0
      if (remembered.size >= 300) remembered.delete(remembered.keys().next().value)
      remembered.set(id, message.text)
      // Only record/refresh IDs at or below refAnchor (or fresh / first-time baseline) so old history never evicts newest IDs.
      if (fresh || (!knownThread && baseline) || (refAnchor >= 0 && i >= refAnchor) || seenIds.size === 0) {
        if (seenIds.has(id)) seenIds.delete(id)
        else sawNew = true
        seenIds.add(id)
      }
      if (!restoreCached(row, message)) hydrateFromDisk(row, message)
      dirty = true
    })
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

  function tick() {
    if (events.signal.aborted) return
    lastTickAt = Date.now()
    if (document.documentElement.dataset.chatTranslateEpoch !== instanceEpoch) {
      globalThis.removeChatTranslate?.()
      return
    }
    const next = threadKey()
    const chatRoute = isChatThread(next)
    const boxes = chatRoute ? Array.from(document.querySelectorAll(composer)).filter(b => b.querySelector(editor) && b.getClientRects().length) : []
    const box = boxes.find(b => b.contains(document.activeElement)) || boxes.find(b => b === activeBox) || boxes[0]
    const threadChanged = next !== thread
    if (box !== activeBox || threadChanged) {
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
        reset(true)
        if (fromDraftToNew) {
          baseline = false
          if (on && mode.value !== 'manual' && isChatThread(thread)) postStore({type: 'watch', thread})
        }
        activeBox = box
        host.remove()
      }
    } else if (route !== location.href) {
      route = location.href
    }
    if (!box || !chatRoute) return
    if (!host.isConnected) {
      box.querySelector('#chat-translate-desktop')?.remove()
      box.prepend(host)
    }
    if (draft && !sending && read(draft.el) !== draft.after) { draft = null; render() }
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
    if (on && (document.hidden || !document.hasFocus() || Date.now() - lastTickAt >= 1800)) tick()
  }
  document.addEventListener('visibilitychange', tick, options)
  const timer = setInterval(tick, 600)
  globalThis.removeChatTranslate = () => {
    on = false
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = null }
    reset(true)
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
