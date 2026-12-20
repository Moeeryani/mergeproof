# Voluntary developer validation · 0.4.0-rc.4

[العربية](#العربية) · [Handbook](handbook.md) · [Playground](../examples/playground/index.html)

## Participant session

This is an unpublished release candidate. Participation is optional. The local tools send no feedback. Only use a project you have permission to inspect. Keep the source, ref names, paths and raw output on your machine.

1. Start a timer before installation. Use the reviewed local archive or a trusted checkout. Record your OS family and Node major version. Note whether this was an upgrade or fresh installation. Run the version check and the isolated demo in the handbook. Stop if the version differs.
2. Open the playground, predict the checkout verdict at 106, then select the 20-cent parallel example. Compare two agents and three. Can you identify which edit to revisit? These are practice tasks.
3. Choose two local commits for a real decision. From that project run the trusted CLI with `audit HEAD main --deep --evidence --brief`, substituting your own refs. Avoid runtime, network and publishing options. Record minutes to a decision or abandonment. State what you would investigate, repair or proceed with. Check what was skipped before relying on the result.
4. If possible, verify one finding against the actual behavior with an independently reviewed test. A disagreement, an empty review or difficulty interpreting coverage is useful feedback. Stop at any point. Day 22–28 follow-up uses a different pair of commits in the same project.

## Private feedback card

Share only if you choose to participate and have an agreed private contact. Review each field first. Omit names, contact details, commit IDs, paths, reports, tokens and any confidential values. Do not commit responses. Use a random project code assigned with consent. A participant can withdraw using that code.

| Field | What to record |
| --- | --- |
| Consent and project code | Explicit consent, random code, enrollment week, optional discovery channel |
| Environment | OS family, Node major, MergeProof version, fresh or upgrade |
| Attempt | Practice or real, completed or abandoned, minutes, stopping point |
| Decision | Investigate, repair, proceed or none. Record verdict, coverage and whether the next step was clear |
| Outcome | Rule family, actionable, noise, pending, missed issue or no findings. Explain with a synthetic example only |
| Follow-up | Week, different pair yes/no/unknown, new decision, most important change requested |

## Maintainer review

Confirm consent first. Keep contact information separate and delete raw notes on withdrawal or within 90 days. Exclude demos and automatic retries. Use one record per consenting project, retaining incomplete attempts. Count activation only after seven days of observation and retention only after day 28. Include unknown follow-ups in the eligible denominator. Split findings by rule and adjudication status. Keep a separate list of unresolved defects, reproduction steps and the decision to fix or defer. Report aggregate counts, medians and limitations according to [success metrics](https://github.com/Moeeryani/mergeproof/blob/feature/v0.4.0/SUCCESS_METRICS.md). With zero participants all rates remain undefined.

## العربية

هذه نسخة تطوير غير منشورة. المشاركة طوعية ولا ترسل الأداة أي ملاحظات تلقائيًا. استخدم مشروعًا تملك إذنًا بفحصه. احتفظ بالشفرة وأسماء الفروع والمسارات والتقارير على جهازك.

1. ابدأ قياس الوقت قبل التثبيت. استخدم أرشيفًا محليًا راجعته أو نسخة موثوقة من المشروع. سجّل عائلة نظام التشغيل والإصدار الرئيسي من Node ونوع التثبيت. اتبع [الدليل العربي](handbook.ar.md) للتحقق من الإصدار وتجربة المثال المعزول. توقّف إذا اختلف الإصدار.
2. افتح المختبر وتوقّع قرار الدفع عند سقف 106، ثم قارن دمج وكيلين بدمج ثلاثة عند سقف 20 سنتًا. حدّد التعديل الذي يستحق المراجعة. هذه تجارب تدريبية.
3. اختر مراجعتين محليتين لاتخاذ قرار حقيقي. شغّل الأداة الموثوقة من داخل مشروعك بالخيارات `audit HEAD main --deep --evidence --brief` بعد استبدال المراجع بما يناسبك. تجنّب خيارات تنفيذ الشفرة والاتصال بالشبكة والنشر. سجّل الوقت حتى القرار أو التوقف. راجع التغطية وحدّد إن كنت ستستقصي المشكلة أو تصلحها أو تتابع الدمج.
4. إن أمكن، تحقّق من إحدى النتائج باختبار مستقل راجعته بنفسك. دوّن التحذير الخاطئ أو المشكلة التي فاتت الأداة أو صعوبة فهم التغطية. يمكنك التوقف في أي وقت. للمتابعة بين اليومين 22 و28 استخدم مراجعتين مختلفتين في المشروع نفسه.

شارك ما تختاره فقط عبر وسيلة خاصة متفق عليها. لا تُدرج أسماء أو معلومات اتصال أو معرّفات Git أو مسارات أو تقارير أو مفاتيح سرية أو قيمًا خاصة، ولا تُضف الإجابات إلى المستودع.

| الحقل | البيانات المطلوبة |
| --- | --- |
| الموافقة ورمز المشروع | موافقة صريحة ورمز عشوائي وأسبوع التسجيل ومصدر التعرف على الأداة إن رغبت |
| البيئة | عائلة النظام وإصدار Node الرئيسي وإصدار الأداة وتثبيت جديد أو ترقية |
| المحاولة | تدريب أو استخدام حقيقي واكتمال أو توقف وعدد الدقائق وموضع التوقف |
| القرار | استقصاء أو إصلاح أو متابعة أو لا قرار، مع نتيجة الفحص والتغطية ووضوح الخطوة التالية |
| النتيجة | فئة القاعدة وفائدة التنبيه أو خطئه أو انتظار التحقق أو مشكلة فائتة أو غياب النتائج. استخدم مثالًا اصطناعيًا فقط |
| المتابعة | الأسبوع وهل تغيّرت المراجعتان والقرار الجديد والتغيير الأهم المطلوب |

يمكنك سحب موافقتك برمز المشروع. يفصل المسؤول معلومات التواصل عن الملاحظات ويحذف البيانات الأولية عند الانسحاب أو خلال 90 يومًا. يستبعد الأمثلة والمحاولات الآلية ويسجّل المحاولات غير المكتملة. يُقاس الاستخدام الأول بعد سبعة أيام والعودة بعد اليوم 28، مع توضيح حالات عدم الرد. لا تُحسب النسب في غياب مشاركين.
