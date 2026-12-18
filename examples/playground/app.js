"use strict";
const el = (id) => document.getElementById(id);
const data = JSON.parse(el("data").textContent);
const ids = Object.keys(data);
let ar = location.hash === "#ar",
  active = "checkout",
  option = 0,
  order = 0;
const t = (english, arabic) => (ar ? arabic : english);
const copy = {
  kicker: ["Offline playground", "مختبر الدمج المحلي"],
  title: ["Will the merge hold?", "هل سيعمل المشروع بعد الدمج؟"],
  intro: [
    "Try five clean Git merges. Change one decision and compare the result with an independent check.",
    "جرّب خمس عمليات دمج بلا تعارض في Git. غيّر قرارًا واحدًا وقارن النتيجة بفحص مستقل.",
  ],
  states: ["Independent check", "الفحص المستقل"],
  clean: ["✓ Clean Git merge", "✓ دمج بلا تعارض"],
  decision: ["MergeProof verdict", "قرار MergeProof"],
  more: ["Reproduce this result", "إعادة التجربة"],
  instructions: [
    "Run from the source checkout with Node 20+ and Git 2.38+. The migration also uses Python 3 with SQLite. The command checks all three variants in temporary repositories.",
    "شغّل الأمر من جذر نسخة المشروع باستخدام Node 20 أو أحدث وGit 2.38 أو أحدث. يحتاج مثال الترحيل أيضًا إلى Python 3 مع SQLite. يفحص الأمر الخيارات الثلاثة في مستودعات مؤقتة.",
  ],
  treeLabel: ["Selected Git tree", "شجرة Git المختارة"],
  filesLabel: ["Files compared", "الملفات التي قورنت"],
  method: [
    "Each choice loads a recorded run on a synthetic example. The generator compares the predicted tree to a real Git merge and checks the values independently. PASS covers only the automated checks performed.",
    "يعرض كل خيار نتيجة مسجلة لمثال اصطناعي. يقارن المولّد الشجرة المتوقعة بنتيجة دمج فعلي في Git ويفحص القيم بشكل مستقل. يقتصر PASS على الفحوص الآلية المنفّذة.",
  ],
  privacy: [
    "Recorded locally · No uploads or telemetry",
    "نتائج محلية · لا رفع للملفات ولا جمع للبيانات",
  ],
  orderLabel: [
    "Choose one of 12 tested merge orders",
    "اختر ترتيبًا من بين ١٢ ترتيبًا جرى اختبارها",
  ],
};
function stories() {
  return {
    checkout: {
      name: t("Checkout", "الدفع"),
      question: t("Set the payment limit", "حدّد سقف الدفع"),
      goal: t(
        "The cart team raised the charge from $100 to $106. How far can the gateway team lower its $108 limit?",
        "رفع فريق السلة المبلغ من 100 إلى 106 دولارات. إلى أي حد يمكن لفريق بوابة الدفع خفض السقف البالغ 108 دولارات؟",
      ),
      choices: ["$102", "$106", "$107"],
      values: ([a, b]) => "$" + a + " ≤ $" + b,
      result: [
        t("The cart is $4 over the limit", "تتجاوز السلة السقف بأربعة دولارات"),
        t("Exactly at the limit", "المبلغ يساوي السقف"),
        t("One dollar to spare", "يتبقى دولار واحد"),
      ],
      reason: t(
        "The target policy allows equality. Each branch works alone. The combined charge must still fit the gateway limit.",
        "تسمح سياسة الفرع الهدف بالمساواة. ينجح كل فرع منفردًا، ويجب ألّا يتجاوز مبلغ السلة بعد الدمج سقف البوابة.",
      ),
    },
    customer: {
      name: t("Customer fields", "حقول العميل"),
      question: t("Choose the API response", "اختر حقول الاستجابة"),
      goal: t(
        "The profile screen now requires an email address as well as the customer ID. Which fields should the service return?",
        "تحتاج شاشة الملف الشخصي الآن إلى البريد الإلكتروني إلى جانب معرّف العميل. ما الحقول التي ينبغي أن تعيدها الخدمة؟",
      ),
      choices: [
        t("ID + phone", "المعرّف والهاتف"),
        t("ID + email", "المعرّف والبريد"),
        t("All four fields", "الحقول الأربعة"),
      ],
      values: ([a, b]) => a.join(", ") + " ⊆ {" + b.join(", ") + "}",
      result: [
        t(
          "The profile loses its email field",
          "يغيب حقل البريد عن الملف الشخصي",
        ),
        t(
          "The screen gets exactly what it needs",
          "تصل الحقول المطلوبة بالضبط",
        ),
        t("Every required field is present", "كل الحقول المطلوبة موجودة"),
      ],
      reason: t(
        "The subset rule checks that each requested key exists. It does not inspect returned values or permissions.",
        "تتحقق القاعدة من وجود كل مفتاح مطلوب. تبقى قيم الحقول والصلاحيات خارج نطاق الفحص.",
      ),
    },
    withdrawal: {
      name: t("Withdrawal limits", "حدود السحب"),
      question: t("Choose the bank’s daily maximum", "اختر الحد اليومي للسحب"),
      goal: t(
        "ATMs now offer whole-dollar withdrawals from $10 to $800. The bank is lowering its $1,000 cap.",
        "تتيح أجهزة الصراف الآن سحب مبالغ صحيحة من 10 إلى 800 دولار. يخفّض البنك سقفه البالغ 1000 دولار.",
      ),
      choices: ["$600", "$800", "$900"],
      values: ([a, b]) =>
        "[" + a.min + ", " + a.max + "] ⊆ [" + b.min + ", " + b.max + "]",
      result: [
        t("The first rejected amount is $601", "أول مبلغ مرفوض هو 601 دولار"),
        t("The two ranges match", "نطاقا المبالغ متطابقان"),
        t("The bank accepts the full range", "يقبل البنك كل المبالغ المعروضة"),
      ],
      reason: t(
        "Both endpoints count. The independent check tries every whole dollar offered by the ATM against the bank’s range.",
        "يشمل الفحص طرفي النطاق. تجرّب أداة التحقق كل مبلغ صحيح يعرضه الصراف ضمن حدود البنك.",
      ),
    },
    migration: {
      name: t("Migration", "ترحيل البيانات"),
      question: t("Choose a database migration", "اختر تعديل قاعدة البيانات"),
      goal: t(
        "The new profile query reads email. Apply the schema change and see whether SQLite can still run it.",
        "يقرأ الاستعلام الجديد حقل البريد الإلكتروني. طبّق تعديل المخطط وتحقّق من قدرة SQLite على تنفيذ الاستعلام.",
      ),
      choices: [
        t("Rename email", "إعادة تسمية البريد"),
        t("Rename city", "إعادة تسمية المدينة"),
        t("Add contact", "إضافة حقل تواصل"),
      ],
      values: (v) => v.join("\n"),
      result: [
        t("SQLite cannot find email", "لم تعثر SQLite على حقل البريد"),
        t(
          "The query works, but city changed",
          "نجح الاستعلام وتغيّر اسم حقل المدينة",
        ),
        t("Both columns remain available", "بقي الحقلان متاحين"),
      ],
      reason:
        option === 0
          ? t(
              "The new SELECT still asks for the old column. Static analysis recommends review. A separate in-memory SQLite check confirms the failure.",
              "يطلب الاستعلام العمود باسمه القديم. يوصي التحليل الساكن بالمراجعة ويؤكد فحص SQLite المستقل فشل الاستعلام.",
            )
          : option === 1
            ? t(
                "SQLite reads email successfully. The rename still merits review for other consumers of city.",
                "تقرأ SQLite البريد بنجاح. تستحق إعادة تسمية حقل المدينة مراجعة أثرها على المستهلكين الآخرين.",
              )
            : t(
                "Adding a column keeps existing reads working. Data backfill needs a separate check.",
                "تحافظ إضافة عمود على الاستعلامات السابقة. يحتاج نقل البيانات القديمة إلى فحص منفصل.",
              ),
    },
    parallel: {
      name: t("Parallel agents", "الوكلاء المتوازون"),
      question: t(
        "Combine three independent edits",
        "ادمج ثلاثة تعديلات مستقلة",
      ),
      goal: t(
        "One agent raises the price from 10 to 12 cents. Another doubles the quantity. Choose a new cap and a merge order.",
        "يرفع وكيل السعر من 10 إلى 12 سنتًا ويضاعف آخر الكمية. اختر سقفًا جديدًا وترتيبًا للدمج.",
      ),
      choices: ["20¢", "24¢", "28¢"],
      values: ([a, b, c]) => a + "¢ × " + b + " = " + a * b + "¢ ≤ " + c + "¢",
      reason: t(
        "All six two-branch orders pass. With a 20¢ cap, all six three-branch orders fail. Changing the order alone cannot lower the total.",
        "تنجح الترتيبات الستة لدمج فرعين. عند سقف 20 سنتًا تفشل الترتيبات الستة لدمج الفروع الثلاثة. تغيير الترتيب وحده لا يخفّض الإجمالي.",
      ),
    },
  };
}
function element(tag, text) {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
function set(id, text) {
  el(id).textContent = text;
}
function pressed(parent, index) {
  Array.from(el(parent).children).forEach((b, i) =>
    b.setAttribute("aria-pressed", String(i === index)),
  );
}
function choose() {
  const story = stories()[active];
  set("question", story.question);
  set("goal", story.goal);
  pressed("demos", ids.indexOf(active));
  el("choices").replaceChildren(
    ...story.choices.map((label, i) => {
      const b = element("button", label);
      b.onclick = () => {
        option = i;
        show();
      };
      return b;
    }),
  );
  el("orders").hidden = active !== "parallel";
  if (active === "parallel") {
    const orders = data.parallel[0].orders;
    el("order").replaceChildren(
      ...orders.map((o, i) => new Option(o.refs.join(" → "), String(i))),
    );
    el("order").value = String(order);
  }
  show();
}
function show() {
  pressed("choices", option);
  const story = stories()[active],
    run = data[active][option];
  const trial = run.orders?.[order] ?? run;
  const labels = run.orders
    ? [t("Base", "الأصل"), "price", "units", "cap"]
    : [t("Base", "الأصل"), t("Target", "الهدف"), t("Incoming", "الوارد")];
  const rows = run.snapshots.slice(0, -1).map((s, i) => [labels[i], s]);
  if (run.orders) {
    for (let i = rows.length - 1; i > 0; i--)
      if (!trial.refs.includes(labels[i])) rows.splice(i, 1);
  }
  const final = run.orders ? trial : run.snapshots.at(-1);
  rows.push([t("Combined", "بعد الدمج"), final]);
  el("snapshots").replaceChildren(
    ...rows.map(([name, s]) => {
      const card = element("div", "");
      card.className = "snapshot" + (s.ok ? "" : " fail");
      const row = element("div", "");
      row.className = "row";
      const check = element(
        "b",
        s.ok ? t("✓ Pass", "✓ نجاح") : t("× Fail", "× فشل"),
      );
      check.className = s.ok ? "good" : "bad";
      row.append(element("b", name), check);
      const code = element(
        "code",
        story
          .values(s.values)
          .replace("≤", s.ok ? "≤" : ">")
          .replace("⊆", s.ok ? "⊆" : "⊈"),
      );
      code.style.whiteSpace = "pre-wrap";
      card.append(row, code);
      return card;
    }),
  );
  set("verdict", trial.verdict);
  el("verdict").dataset.value = trial.verdict;
  set(
    "outcome",
    run.orders
      ? trial.refs.length === 2
        ? t("This pair stays within the cap", "هذا الزوج ضمن السقف")
        : trial.ok
          ? t("All three edits fit together", "تنجح التعديلات الثلاثة معًا")
          : t(
              "The third edit breaks the rule",
              "يؤدي التعديل الثالث إلى مخالفة القاعدة",
            )
      : story.result[option],
  );
  set("why", story.reason);
  const signals = run.signals?.map(
    (s) => s.evidence + " · " + s.rule + " · " + s.attribution,
  ) ?? [trial.refs.join(" → ") + " · " + run.rule];
  el("signals").replaceChildren(
    ...(signals.length
      ? signals.map((s) => element("code", s))
      : [
          element(
            "small",
            t("No findings in this run", "لا توجد ملاحظات في هذا الفحص"),
          ),
        ]),
  );
  set(
    "scope",
    run.orders
      ? t(
          "12 orders tested · 0 skipped",
          "جرى اختبار ١٢ ترتيبًا دون استبعاد أي منها",
        )
      : run.coverage
        ? t(
            "Automated scope complete · Static analysis",
            "اكتمل نطاق الفحص الآلي · تحليل ساكن",
          )
        : t(
            "Partial coverage · Inspect the gaps",
            "تغطية جزئية · راجع الفجوات",
          ),
  );
  set("command", "npm run playground -- " + active);
  set("tree", trial.tree);
  set("files", run.files.join("  ·  "));
}
function display() {
  document.documentElement.lang = ar ? "ar" : "en";
  document.documentElement.dir = ar ? "rtl" : "ltr";
  document.title = t(
    "MergeProof · Merge playground",
    "MergeProof · مختبر الدمج",
  );
  set("language", t("العربية", "English"));
  el("language").lang = ar ? "en" : "ar";
  for (const [id, strings] of Object.entries(copy)) set(id, t(...strings));
  const cases = stories();
  el("demos").setAttribute("aria-label", t("Demo", "المثال"));
  el("demos").replaceChildren(
    ...ids.map((id, i) => {
      const b = element("button", cases[id].name);
      b.prepend(element("span", "0" + (i + 1)));
      b.onclick = () => {
        active = id;
        option = 0;
        order =
          id === "parallel"
            ? data.parallel[0].orders.findIndex((r) => r.refs.length === 3)
            : 0;
        choose();
      };
      return b;
    }),
  );
  choose();
}
el("language").onclick = () => {
  ar = !ar;
  display();
};
el("order").onchange = () => {
  order = Number(el("order").value);
  show();
};
display();
