/* بيانات وهمية للعرض والاختبار فقط (?demo). لا تُحفظ ولا تُرسل لأي مكان، وكل الأسماء مختلقة. */
(function (root) {
  'use strict';
  function build(today) {
    const T = Date.parse(today + 'T00:00:00Z');
    const d = n => new Date(T + n * 864e5).toISOString().slice(0, 10);
    const ts = n => new Date(T + n * 864e5).toISOString();
    const P = ['مؤسسة الأفق التجريبية', 'شركة المدار الوهمية', 'متجر النموذج للتجزئة', 'مؤسسة البيان التجريبية', 'شركة الواحة النموذجية', 'محلات الريادة التجريبية', 'مؤسسة الضياء الوهمية', 'شركة السحاب النموذجية'];
    const cases = P.slice(0, 6).map((p, i) => ({ id: 'c' + i, plaintiff: i % 3 ? 'شركة تمكين الدولية' : p, defendant: i % 3 ? p : 'شركة تمكين الدولية', caseNo: '47' + (1200 + i * 37), court: ['المحكمة التجارية بجدة', 'المحكمة التجارية بالرياض', 'المحكمة العمالية بجدة'][i % 3], subject: ['مطالبة مالية بقيمة بضاعة', 'فسخ عقد توريد', 'مستحقات عمالية'][i % 3], side: i % 3 ? 'مدعية' : 'مدعى عليها', claimAmount: [184000, 92500, 41000, 260000, 37800, 128000][i], awarded: i === 1 ? 80000 : i === 4 ? 30000 : 0, status: ['قيد النظر', 'صدر حكم', 'قيد النظر', 'محجوزة للحكم', 'منتهية', 'قيد النظر'][i], circuit: 'الدائرة ' + (i + 1),
      claims: ['المطالبة بقيمة بضاعة موردة لم تسدد', 'طلب المدعي: فسخ عقد التوريد وإعادة الدفعة المقدمة.\nتفاصيل الوقائع كما وردت في الصحيفة', 'إلزام المدعى عليها بـ:\n١- تسليم الأجور المتأخرة وقدرها (٣٠,٠٠٠.٠٠) ثلاثون ألف ريال.\n٢- تسليم بدل الإجازات وقدره (٦,٠٠٠.٠٠) ستة آلاف ريال.\n٣- منح شهادة خدمة للمدة من تاريخ ١٤٤٢/٠١/٠١هـ.\n٤- تسليم مكافأة نهاية الخدمة وقدرها (٥,٠٠٠.٠٠) خمسة آلاف ريال.', 'المسؤولية الناشئة عن الفعل الضار', 'لا يوجد', 'تعويض عن تأخير التوريد'][i], filed: d(-200 + i * 20), updatedAt: ts(-i * 3),
      deadlines: i === 1 ? [{ date: d(2), label: 'آخر يوم لتقديم الاستئناف' }] : i === 3 ? [{ date: d(9), label: 'تقديم مذكرة ختامية' }] : [] }));
    const hearings = [
      { id: 'h0', caseId: 'c0', date: d(0), time: '10:30', status: 'مجدولة', attendee: 'أحمد', place: 'جلسة مرئية' },
      { id: 'h1', caseId: 'c2', date: d(2), time: '09:00', status: 'مجدولة', attendee: 'المحامي الخارجي' },
      { id: 'h2', caseId: 'c5', date: d(5), time: '11:15', status: 'مجدولة', attendee: 'أحمد' },
      { id: 'h3', caseId: 'c3', date: d(-3), time: '12:00', status: 'مجدولة' },
      { id: 'h4', caseId: 'c1', date: d(-20), time: '10:00', status: 'منعقدة', result: 'صدر الحكم بإلزام المدعى عليها', nextTasks: 'استلام صك الحكم وتقديم طلب التنفيذ', tasksDue: d(1) },
    ];
    const taradi = [{ id: 't0', plaintiff: 'شركة تمكين الدولية', defendant: P[6], subject: 'مستحقات توريد', date: d(1), time: '13:00', status: 'مجدولة', claimAmount: 45000 }];
    const executions = P.map((p, i) => ({ id: 'e' + i, respondent: p, reqNo: '78' + (3300 + i * 11), applicant: 'شركة تمكين الدولية', claimAmount: [120000, 80000, 64000, 230000, 18500, 47000, 99000, 15000][i], paid: [40000, 80000, 10000, 0, 18500, 12000, 0, 5000][i], remaining: [80000, 0, 54000, 230000, 0, 35000, 99000, 10000][i], status: [0, 1, 0, 0, 1, 0, 0, 0][i] ? 'منتهي' : 'قيد التنفيذ', branch: ['جدة', 'الرياض', 'الدمام', 'جدة'][i % 4], caseId: i === 4 ? 'c4' : undefined, filed: d(-300 + i * 25), updatedAt: ts(-[50, 5, 95, 34, 2, 12, 120, 8][i]) }));
    const violations = [
      { id: 'v0', authority: 'أمانة محافظة جدة', number: 'V-55102', reason: 'لوحة بدون ترخيص', amount: 10000, status: 'غير مسدد', objDeadline: d(3), payDeadline: d(25), date: d(-12), city: 'جدة' },
      { id: 'v1', authority: 'وزارة الموارد البشرية', number: 'V-55210', reason: 'تأخر تحديث بيانات', amount: 5000, status: 'غير مسدد', objDeadline: d(11), date: d(-5), city: 'الرياض' },
      { id: 'v2', authority: 'أمانة منطقة الرياض', number: 'V-54990', reason: 'نظافة الموقع', amount: 2000, status: 'قيد الاعتراض', objRef: 'OBJ-1', payDeadline: d(6), date: d(-30), city: 'الرياض' },
      { id: 'v3', authority: 'الدفاع المدني', number: 'V-53001', reason: 'طفايات منتهية', amount: 3000, status: 'ملغاة', date: d(-80), city: 'الدمام' },
      { id: 'v4', authority: 'أمانة محافظة جدة', number: 'V-52877', reason: 'إشغال رصيف', amount: 1500, status: 'مسددة', date: d(-60), city: 'جدة' },
      { id: 'v5', authority: 'هيئة الزكاة والضريبة', number: 'V-55333', reason: 'تأخر تقديم إقرار', amount: 7500, status: 'غير مسدد', date: d(-2), city: 'جدة' },
    ];
    const contracts = [
      { id: 'k0', trade_name: P[0], fileKind: 'جملة', status: 'ساري', end: d(24), noticeDays: 21, value: 350000, customer_code: 'W-1021' },
      { id: 'k1', trade_name: P[1], fileKind: 'جملة', status: 'ساري', end: d(41), value: 120000, customer_code: 'W-1044' },
      { id: 'k2', trade_name: P[7], fileKind: 'تركيب', status: 'ساري', end: d(200), value: 90000, customer_code: 'I-208' },
      { id: 'k3', trade_name: P[2], fileKind: 'جملة', status: 'مراجعة', value: 60000, customer_code: 'W-1090' },
      { id: 'k4', trade_name: P[4], fileKind: 'جملة', status: 'توقيع', bond_type: 'إلكتروني (نافذ)', bond_amount: '80000', bond_date: d(-1), stages: { chamberAt: d(-1) } },
      { id: 'k5', trade_name: P[5], fileKind: 'جملة', status: 'توقيع', bond_type: 'إلكتروني (نافذ)', bond_amount: '45000', bond_date: d(-5) },
      { id: 'k6', trade_name: P[6], fileKind: 'جملة', status: 'توقيع', bond_type: 'إلكتروني + ورقي', bond_amount: '120000', bond_date: d(-7) },
      { id: 'k7', trade_name: P[3], fileKind: 'جملة', status: 'توقيع', bond_type: 'إلكتروني (نافذ)', bond_amount: '30000', bond_date: d(-9) },
    ];
    const poa = [{ id: 'p0', kind: 'وكالة', holder: 'المحامي الخارجي', number: '4410028', status: 'سارية', expiry: d(17) }, { id: 'p1', kind: 'ترخيص', holder: 'فرع جدة', number: 'L-77', status: 'سارية', expiry: d(160) }];
    const bonds = [{ id: 'b0', bondNo: 'N-90012', debtor: P[3], amount: 75000, status: 'قائم', dueDate: d(-4), kind: 'سند لأمر' }, { id: 'b1', bondNo: 'N-90044', debtor: P[5], amount: 33000, status: 'قائم', dueDate: d(19), kind: 'سند لأمر' }];
    const requests = [{ id: 'r0', title: 'مراجعة عقد توريد جديد', dept: 'المشتريات', kind: 'مراجعة عقد', priority: 'عالية', due: d(-1), status: 'قيد المعالجة' }, { id: 'r1', title: 'صياغة تفويض لمندوب', dept: 'المبيعات', kind: 'وكالة أو تفويض', priority: 'عادية', due: d(6), status: 'مسند' }, { id: 'r2', title: 'رأي في خصم مستحقات موظف', dept: 'الموارد البشرية', kind: 'استشارة', status: 'بانتظار الاعتماد' }];
    const attest = [{ id: 'a0', title: 'شهادة تعريف بالشركة', docType: 'شهادة', chamber: 'غرفة جدة', status: 'عليه ملاحظات', submitted: d(-4), fees: 150 }, { id: 'a1', title: 'تفويض مندوب', docType: 'تفويض', chamber: 'غرفة الرياض', status: 'مُسلَّم', submitted: d(-20), fees: 150 }];
    const consults = [{ id: 'q0', title: 'حدود صلاحية المدير الإقليمي في التوقيع', requester: 'الإدارة العليا', date: d(-9), status: 'قيد المراجعة' }];
    const investigations = [{ id: 'i0', title: 'تحقيق إداري في عهدة فرع', ref: 'INV-12', opened: d(-38), status: 'قيد التحقيق' }];
    return { cases, hearings, taradi, executions, violations, contracts, poa, bonds, requests, attest, consults, investigations, lawyers: [{ id: 'l0', name: 'محامٍ خارجي (وهمي)', firm: 'مكتب تجريبي', status: 'نشط' }], bankrupt: [] };
  }
  root.TL_DEMO = build;
})(typeof self !== 'undefined' ? self : this);
