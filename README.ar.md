# MergeProof

**يُتمّ Git دمج الفرعين دون تعارض. يتحقّق MergeProof مما إذا كانا لا يزالان يعملان معًا.**

**الإصدار المرشّح v0.4.0-rc.3 غير منشور** · ثُبّتت الميزات والواجهات العامة للتحقّق المحلي. [ملاحظات الإصدار والفحوص المتبقية](docs/verification/v0.4.0-rc.3.md) · نزّل [المختبر التفاعلي](examples/playground/index.html) وافتحه محليًا واختر «العربية». شغّل `npm run playground -- checkout` لإعادة التجربة الأولى. يشرح [الدليل العربي](docs/handbook.ar.md) الانتقال من الإصدار السابق وبنية الأداة وتطوير الكواشف والإضافات وحل المشكلات. راجع [خطة التجربة الطوعية](docs/beta.md#العربية) للفحص المحلي.

استكشف [منهجية القياس](benchmark/mergeproof-bench/README.md) و[لوحة النتائج المحلية](benchmark/mergeproof-bench/index.html). شغّل `npm run benchmark:verify` من نسخة المستودع للتحقق من النتائج. تُعرض التغييرات البنيوية والإصلاحات التاريخية وحالات الدمج الافتراضية في مجموعات منفصلة.

شغّل `node skills/mergeproof/scripts/cli.mjs setup --brief` لاختيار الفرعين ونطاق الفحص. يعرض [التقرير المحلي](docs/guide.md#guided-review-and-reports) النتائج حسب درجة الخطورة ويعمل دون اتصال. يمكنك أيضًا [ربط المحرّر](integrations/vscode/README.md) أو [إعداد خادم MCP](docs/guide.md#local-agent-connections).

يعرض [مستكشف التأثير](docs/guide.md#semantic-dependency-graph) الروابط بين الواجهة الأمامية والخادم وقاعدة البيانات. جرّب `npm run demo:impact -- impact.html` ثم افتح التقرير محليًا. يتحقق المثال من الخطأ والإصلاح باستخدام SQLite.

جرّب [الفحص التدريجي](docs/guide.md#incremental-scans-and-resource-limits) بالأمر `node skills/mergeproof/scripts/cli.mjs scan feature main`. يعطي الفحص الأولوية للملفات المتغيّرة وتبعياتها ويعرض عدد الملفات المستبعَدة. التخزين المؤقت الدائم اختياري، وقد يحتوي على قيم حساسة. احتفظ به في مجلد خاص خارج المشروع.

شغّل `npm run demo:repair` لتجربة إصلاح معزول. يتيح الأمر `repair SOURCE TARGET` [معاينة التعديل وتوليد اختبار](docs/guide.md#repair-previews-and-regression-tests) دون تطبيقه على ملفاتك. يتطلّب تشغيل الاختبارات ومشاركة ملخّص مع نموذج اختياري موافقتين منفصلتين.

قارن [الفروع ومساحات العمل وترتيب الدمج](docs/guide.md#parallel-changes-and-merge-order) باستخدام `matrix` و`stack` و`worktrees` و`watch`. شغّل `npm run demo:parallel` لتجربة حالة ينجح فيها دمج أي فرعين ويتجاوز المبلغ الحد المسموح به عند دمج الفروع الثلاثة. تبقى محتويات الملفات غير المتتبّعة خارج الفحص ما لم تُضف `--include-untracked`.

شغّل المثال من مجلد المشروع. يضيف الخيار `--evidence` نتيجة PASS عندما تكتمل الفحوص المختارة ولا تبقى ملاحظات نشطة. لا يضمن ذلك سلامة التطبيق. استخدم `--block-on-review` مع هذا الخيار لمنع الدمج عند وجود تحذير نشط. هذه الخيارات غير متاحة في النسخة المنشورة على npm.

أضف `--counterexamples` لعرض القيم العددية التي تخالف [قواعد العمل](docs/contracts.md#business-rules-in-040-alpha2) المدعومة. احتفظ بالتقارير محليًا فقد تتضمن قيمًا حساسة من إعدادات المشروع.

[نتائج الفحص في 19 مشروعًا](benchmark/frameworks/README.md) · [تصفح النتائج محليًا](benchmark/explorer.html) · [القواعد المخصصة وتوليد الاختبارات](docs/extensions.md)

يفحص [اختبار الإصدار التجريبي الثاني](benchmark/registry/README.md) تفرّد الأسماء في 600 عملية دمج أُعيد بناؤها من تغييرات حقيقية. يشمل فحص Python الآن الوسائط المسمّاة.

[دليل الإصدار](docs/guide.md) · [نتائج الاختبارات](benchmark/bench/README.md)

```sh
node skills/mergeproof/scripts/cli.mjs demo --evidence --counterexamples --html checkout.html
```

افتح التقرير محليًا لتتبّع العلاقة بين المبلغ والحد المسموح به. يتحقق المثال من الإصلاح بمحاكاة دمج ثانية.

[English](README.md) · [الإصدار 0.3.1-rc.1](https://github.com/Moeeryani/mergeproof/releases/tag/v0.3.1-rc.1)

قد ينجح الدمج في Git ويتعطل التطبيق. تخيّل أن فرعًا رفع مبلغ الدفع إلى 106، بينما خفّض فرع آخر الحد المسموح به إلى 102 في ملف مختلف. ينجح كل فرع بمفرده وتفشل عملية الدفع بعد الدمج.

تقارن الأداة القاعدة التي تحددها في أربعة مواضع، وهي نقطة التفرع والفرع المستهدف والفرع الوارد ونتيجة الدمج المتوقعة. يمكنك [تجربة المثال](docs/contracts.md) محليًا.

## اكتشاف القواعد

يكتشف الفحص العميق علاقات محتملة بين الحقول ويستفيد من سجل Git عندما تتغير قيمتان معًا عبر عدة مراجعات. يبقى الاقتراح للمراجعة إلى أن تعتمد القاعدة. يدعم الفحص ملفات JSON وYAML ويتتبّع السجلات بعد تغيّر ترتيبها. راجع [خمس عمليات دمج حقيقية وإصلاحاتها](benchmark/SCALE.md) في مشاريع التجارة الإلكترونية وإدارة المحتوى.

```sh
mergeproof audit feature main --discover --suggest candidates.json --html evidence.html
```

راجع [منهجية الاكتشاف](docs/discovery.md) و[التجارب على مستودعات عامة](benchmark/PUBLIC.md). يتيح الخيار `--check` تشغيل اختبار محدد داخل Docker بعد مراجعة الشيفرة والموافقة على تنفيذها.

## تثبيت الإصدار التجريبي المنشور

تحتاج إلى Node.js 20 أو أحدث وGit 2.38 أو أحدث.

ثبّت [الأداة من npm](https://www.npmjs.com/package/@moeeryani/mergeproof).

```sh
npm install -g @moeeryani/mergeproof@0.3.1-rc.1
mergeproof --version
```

لتجربة مثال الدفع في مستودع مؤقت، نزّل الإصدار وشغّل المثال.

```sh
git clone --branch feature/v0.4.0 https://github.com/Moeeryani/mergeproof.git
cd mergeproof
npm run demo:discover
```

داخل مستودع مشروعك، حدّث الفروع أولًا ثم ضع الفرع الوارد قبل الفرع المستهدف.

```sh
mergeproof audit feature main --deep --html report.html --output report.json
```

لفحص طلب دمج محليًا، ثبّت أداة GitHub CLI وسجّل الدخول واجلب النسختين المطلوبتين ثم شغّل `mergeproof pr 42 --deep`.

لمعاينة التعليق والفحص دون نشر، شغّل `mergeproof audit feature main --github-preview preview.json`. يتطلب [الإرسال إلى GitHub](docs/guide.md#github-review-delivery) تحديد المستودع وخيار إرسال صريح. تظل طلبات الدمج من المستودعات المتفرعة للقراءة فقط.

## تثبيت المهارة

```sh
npx skills add Moeeryani/mergeproof --skill mergeproof
```

اختر المساعد ونطاق التثبيت، ثم جرّب الطلب التالي.

> $mergeproof افحص دمج feature في main بعمق. وضّح ما يتعطّل بعد الدمج فقط، واذكر الملفات والاختبارات الناقصة دون تعديل المشروع.

## قراءة النتيجة

- **0 REVIEW أو PASS** راجع التحذيرات والفحوص المتبقية قبل اتخاذ القرار.
- **1 BLOCK** فشل فحص حاسم مثل قاعدة معتمدة أو اختبار، أو ظهرت علامات تعارض متبقية.
- **2 CONFLICT** يحتاج Git إلى حل تعارض.
- **3 INCOMPLETE** تعذّر إكمال الفحص أو حدث خطأ.

تقرأ الأداة التغييرات المحفوظة في سجل Git فقط. لا تشغّل اختبارات التطبيق تلقائيًا. تتضمن المهارة 40 بندًا للمراجعة. لا تضمن النتيجة سلامة التطبيق. تستند [نتائج القياس](benchmark/README.md) إلى أمثلة مصطنعة بقواعد محددة مسبقًا. احتفظ بالتقارير الحساسة محليًا.
