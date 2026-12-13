(function (global) {
  'use strict';

  const ENTITY_NAME = 'Agusan del Sur State University';
  const FUND_CLUSTER = 'MDS Current';
  const BANK_NAME_ACCOUNT = 'LBP / 2452-9000-00';

  const RCI_CHECKS = [
    {
      date: '06/04/2026',
      checkNo: '1001',
      dvNo: '26-06-0765',
      orsBursNo: '2026-06-0614',
      payee: 'Jake Yacapin',
      uacsCode: '50207020-00',
      accountTitle: 'Other Maintenance and Operating Expenses',
      nature: 'CA, Salary of Project Staff for May 16-31, 2026',
      amount: '9900',
      tin: '412-890-334-000',
      address: 'Project Operations Division, Main Campus',
      rc: '10-001-04',
      mfoPap: '310100100001000',
    },
    {
      date: '06/04/2026',
      checkNo: '1002',
      dvNo: '26-06-0770',
      orsBursNo: '2026-06-0615',
      payee: 'Jake Yacapin',
      uacsCode: '50212990-00',
      accountTitle: 'Other General Services',
      nature: 'CA, Salary of JO Staff for May 16-31, 2026',
      amount: '16800',
      tin: '412-890-334-000',
      address: 'Project Operations Division, Main Campus',
      rc: '10-001-04',
      mfoPap: '310100100001000',
    },
    {
      date: '06/05/2026',
      checkNo: '1003',
      dvNo: '26-04-0592',
      orsBursNo: '2026-04-0467',
      payee: 'Jake Yacapin',
      uacsCode: '50206010-00',
      accountTitle: 'Awards/Rewards Expenses',
      nature: 'CA, Payroll for Student Prizes',
      amount: '12800',
      tin: '412-890-334-000',
      address: 'Student Affairs & Services Office',
      rc: '10-001-03',
      mfoPap: '310100100001000',
    },
    {
      date: '06/05/2026',
      checkNo: '1004',
      dvNo: '26-06-0782',
      orsBursNo: '2026-06-0644',
      payee: 'Suarez Sister Metal Arts',
      uacsCode: '50203990-00',
      accountTitle: 'Other Supplies and Materials Expenses',
      nature: 'Pymt., PO#26-05-265A, Service Ring for Retirees',
      amount: '91000',
      tin: '189-442-110-000',
      address: 'Cebu City / Regional Delivery',
      rc: '10-001-01',
      mfoPap: '310100100001000',
    },
    {
      date: '06/13/2026',
      checkNo: '1005',
      dvNo: '26-06-0778',
      orsBursNo: '2026-06-0631',
      payee: 'Jake Yacapin',
      uacsCode: '50207020-00',
      accountTitle: 'Other Maintenance and Operating Expenses',
      nature: 'CA, Payment for Farm Tractor Operator for Soybean Project',
      amount: '13500',
      tin: '412-890-334-000',
      address: 'Agricultural Research & Extension Unit',
      rc: '10-001-02',
      mfoPap: '310100100002000',
    },
    {
      date: '06/13/2026',
      checkNo: '1006',
      dvNo: '26-06-0781',
      orsBursNo: '2026-06-0623',
      payee: 'Bora bora Resort',
      uacsCode: '50203990-00',
      accountTitle: 'Other Supplies and Materials Expenses',
      nature: 'Pymt., PO#26-03-102, Catering Services',
      amount: '104400',
      tin: '245-610-812-000',
      address: 'San Francisco, Agusan del Sur',
      rc: '10-001-02',
      mfoPap: '310100100001000',
    },
    {
      date: '06/13/2026',
      checkNo: '1007',
      dvNo: '26-06-0793',
      orsBursNo: '2026-06-0652',
      payee: 'Emcorrect, Inc.',
      uacsCode: '50207020-00',
      accountTitle: 'Other Maintenance and Operating Expenses',
      nature: 'Pymt. PO#26-05-220, Refrigerator Inverter',
      amount: '41200',
      tin: '004-812-390-000',
      address: 'Cagayan de Oro City, Misamis Oriental',
      rc: '10-001-02',
      mfoPap: '310100100001000',
    },
    {
      date: '06/13/2026',
      checkNo: '1008',
      dvNo: '26-06-0780',
      orsBursNo: '2026-06-0622',
      payee: 'U and I Catering Services',
      uacsCode: '50203990-00',
      accountTitle: 'Other Supplies and Materials Expenses',
      nature: 'Pymt., PO#26-05-263, Catering Services for TESDA Visit',
      amount: '2000',
      tin: '318-774-205-000',
      address: 'Bunawan, Agusan del Sur',
      rc: '10-001-01',
      mfoPap: '310100100001000',
    },
    {
      date: '06/13/2026',
      checkNo: '1009',
      dvNo: '26-06-0783',
      orsBursNo: '2026-06-0624',
      payee: 'U and I Catering Services',
      uacsCode: '50203990-00',
      accountTitle: 'Other Supplies and Materials Expenses',
      nature: "Pymt., PO#26-03-107, Catering Services for 2026 Women's Month",
      amount: '4300',
      tin: '318-774-205-000',
      address: 'Bunawan, Agusan del Sur',
      rc: '10-001-01',
      mfoPap: '310100100001000',
    },
    {
      date: '06/18/2026',
      checkNo: '1010',
      dvNo: '26-06-0816',
      orsBursNo: '2026-06-0667',
      payee: 'Jake Yacapin',
      uacsCode: '50207020-00',
      accountTitle: 'Other Maintenance and Operating Expenses',
      nature: 'CA, Establishment of solar panel mounting structure',
      amount: '27600',
      tin: '412-890-334-000',
      address: 'Facilities & Engineering Unit',
      rc: '10-001-04',
      mfoPap: '310100100002000',
    },
    {
      date: '06/18/2026',
      checkNo: '1011',
      dvNo: '26-06-0801',
      orsBursNo: '2026-06-0669',
      payee: 'Landbank of the Philippines',
      uacsCode: '',
      accountTitle: 'Due to GOCCs / LBP Loan Remittance',
      nature: 'Remitt., LBP Loan for June 2026',
      amount: '1207200',
      tin: '000-470-861-000',
      address: 'San Francisco Branch, Agusan del Sur',
      rc: '10-001-01',
      mfoPap: '100000100001000',
    },
    {
      date: '06/18/2026',
      checkNo: '1012',
      dvNo: '26-06-0809',
      orsBursNo: '2026-06-0641',
      payee: 'PHIC',
      uacsCode: '',
      accountTitle: 'Due to PhilHealth',
      nature: 'Remitt., Newly Hired Personnel for Dec. 2024 - Apr. 2026',
      amount: '58500',
      tin: '005-248-910-000',
      address: 'Philippine Health Insurance Corporation, Caraga',
      rc: '10-001-01',
      mfoPap: '100000100001000',
    },
    {
      date: '06/18/2026',
      checkNo: '1013',
      dvNo: '26-06-0834',
      orsBursNo: '2026-06-0675',
      payee: 'SK Auto Parts Trading',
      uacsCode: '50213060-01',
      accountTitle: 'Repairs and Maintenance - Transportation Equipment',
      nature: 'Pymt., PO#26-04-151, Engine Parts',
      amount: '20100',
      tin: '294-118-502-000',
      address: 'Butuan City, Agusan del Norte',
      rc: '10-001-03',
      mfoPap: '310100100001000',
    },
    {
      date: '06/18/2026',
      checkNo: '1014',
      dvNo: '26-06-0787',
      orsBursNo: '2026-06-0606',
      payee: 'U and I Catering Services',
      uacsCode: '50203990-00',
      accountTitle: 'Other Supplies and Materials Expenses',
      nature: "Pymt., PO#26-03-106, Catering Services for 2026 Women's Month",
      amount: '42800',
      tin: '318-774-205-000',
      address: 'Bunawan, Agusan del Sur',
      rc: '10-001-01',
      mfoPap: '310100100001000',
    },
    {
      date: '06/20/2026',
      checkNo: '1015',
      dvNo: '26-06-0864',
      orsBursNo: '2026-06-0695',
      payee: 'Jake Yacapin',
      uacsCode: '50207020-00',
      accountTitle: 'Other Maintenance and Operating Expenses',
      nature: 'CA, Salary of Project Staff for June 1 - 15, 2026',
      amount: '10600',
      tin: '412-890-334-000',
      address: 'Project Operations Division, Main Campus',
      rc: '10-001-04',
      mfoPap: '310100100001000',
    },
    {
      date: '06/20/2026',
      checkNo: '1016',
      dvNo: '26-06-0876',
      orsBursNo: '2026-05-0604',
      payee: 'Jake Yacapin',
      uacsCode: '50216010-00',
      accountTitle: 'Labor and Wages',
      nature: 'CA, Labor and wages of Student Assistant',
      amount: '3900',
      tin: '412-890-334-000',
      address: 'Student Affairs & Services Office',
      rc: '10-001-03',
      mfoPap: '310100100001000',
    },
    {
      date: '06/20/2026',
      checkNo: '1017',
      dvNo: '26-06-0867',
      orsBursNo: '2026-06-0700',
      payee: 'Jake Yacapin',
      uacsCode: '50212990-00',
      accountTitle: 'Other General Services',
      nature: 'CA, Salary of JO Staff for June 1 - 15, 2026',
      amount: '5400',
      tin: '412-890-334-000',
      address: 'Project Operations Division, Main Campus',
      rc: '10-001-04',
      mfoPap: '310100100001000',
    },
    {
      date: '06/20/2026',
      checkNo: '1018',
      dvNo: '26-06-0838',
      orsBursNo: '2026-06-0701',
      payee: 'HDMF',
      uacsCode: '',
      accountTitle: 'Due to Pag-IBIG',
      nature: 'Remitt., Premiums and Loan Payment of JO Staff for April 2026',
      amount: '10700',
      tin: '000-792-415-000',
      address: 'Home Development Mutual Fund (Pag-IBIG)',
      rc: '10-001-01',
      mfoPap: '100000100001000',
    },
  ];

  function splitFiveAmounts(totalNum) {
    const t = Math.round(Number(totalNum) || 0);
    const a = Math.round((t * 0.35) / 100) * 100 || Math.floor(t * 0.35);
    const b = Math.round((t * 0.25) / 100) * 100 || Math.floor(t * 0.25);
    const c = Math.round((t * 0.20) / 100) * 100 || Math.floor(t * 0.20);
    const d = Math.round((t * 0.12) / 100) * 100 || Math.floor(t * 0.12);
    const e = t - (a + b + c + d);
    return [a, b, c, d, e];
  }

  function buildDvSample(row, idx) {
    const jevSeq = String(401 + idx).padStart(4, '0');
    const matchedPo = typeof PO_PRESETS !== 'undefined'
      ? PO_PRESETS.find((p) => p.checkNo === row.checkNo)
      : null;

    let boxAItems;
    if (matchedPo && Array.isArray(matchedPo.items) && matchedPo.items.length >= 5) {
      boxAItems = matchedPo.items.map((it) => ({
        particulars: it.description + ' (' + it.quantity + ' ' + it.unit + ' @ ₱' + Number(it.unitCost).toLocaleString('en-US') + ')',
        rc: row.rc,
        mfoPap: row.mfoPap,
        amount: String(Number(it.quantity) * Number(it.unitCost)),
      }));
    } else {
      const parts = splitFiveAmounts(row.amount);
      const labels = [
        row.nature + ' — Tranche / Personnel Group A (Check #' + row.checkNo + ')',
        row.nature + ' — Tranche / Personnel Group B',
        row.nature + ' — Tranche / Personnel Group C',
        row.nature + ' — Statutory / Supplemental Allocation',
        row.nature + ' — Final Adjustment & Clearance (ORS ' + row.orsBursNo + ')',
      ];
      boxAItems = parts.map((amt, i) => ({
        particulars: labels[i],
        rc: row.rc,
        mfoPap: row.mfoPap,
        amount: String(amt),
      }));
    }

    return {
      entityName: ENTITY_NAME,
      fundCluster: FUND_CLUSTER,
      date: row.date,
      dvNo: row.dvNo,
      linkedPrNo: matchedPo ? matchedPo.prNo : '',
      linkedPoNo: matchedPo ? matchedPo.poNo : '',
      modeMds: true,
      modeCommercial: false,
      modeAda: false,
      modeOthers: false,
      modeOthersText: '',
      payee: row.payee,
      tinEmployeeNo: row.tin,
      orsBursNo: row.orsBursNo,
      address: row.address,
      items: boxAItems,
      supervisorInfo: 'CARLOS A. REYES — Administrative Officer IV',
      accountingRows: [
        { accountTitle: row.accountTitle, uacsCode: row.uacsCode, debit: row.amount, credit: '' },
        { accountTitle: 'Cash - Modified Disbursement System (MDS), Regular', uacsCode: '10104040-00', debit: '', credit: row.amount },
        { accountTitle: '', uacsCode: '', debit: '', credit: '' },
      ],
      certCashAvailable: true,
      certAda: false,
      certDocsComplete: true,
      cPrintedName: 'ELENA R. VILLANUEVA, CPA',
      cPosition: 'Head, Accounting Unit/Authorized Representative',
      cDate: row.date,
      dPrintedName: 'ENGR. ROBERTO L. MENDOZA',
      dPosition: 'Agency Head/Authorized Representative',
      dDate: row.date,
      checkAdaNo: row.checkNo,
      eCheckDate: row.date,
      bankNameAccount: BANK_NAME_ACCOUNT,
      eSigDate: row.date,
      ePrintedName: row.payee,
      jevNo: '2026-06-' + jevSeq,
      jevDate: row.date,
      officialReceiptInfo: 'RCI Report No. 2026-06-06 • Check #' + row.checkNo + ' dtd ' + row.date,
    };
  }

  const PO_PRESETS = [
    {
      poNo: '26-05-265A',
      date: '05/25/2026',
      dateOfDelivery: '06/04/2026',
      supplier: 'Suarez Sister Metal Arts',
      address: 'Cebu City / Regional Delivery',
      tin: '189-442-110-000',
      modeOfProcurement: 'Small Value Procurement',
      placeOfDelivery: 'HRMD / Supply & Property Unit',
      orsBursNo: '2026-06-0644',
      orsBursDate: '06/04/2026',
      amount: '91000',
      checkNo: '1004',
      dvNo: '26-06-0782',
      prNo: '26-05-142',
      prDate: '05/12/2026',
      officeSection: 'Human Resource Management Division',
      rcc: '10-001-01',
      purpose: 'Service Rings for Retirees (CY 2026 Loyalty & Retirement Awardees) — PO#26-05-265A / Ck#1004.',
      items: [
        { stockProperty: 'AW-2026-01', unit: 'pc', description: '14K Gold-Plated Service Ring — 25-Year Retiree Awardees', quantity: '6', unitCost: '4800', amount: '' },
        { stockProperty: 'AW-2026-02', unit: 'pc', description: '14K Gold-Plated Service Ring — 20-Year Retiree Awardees', quantity: '8', unitCost: '4500', amount: '' },
        { stockProperty: 'AW-2026-03', unit: 'pc', description: '14K Gold-Plated Service Ring — 15-Year Retiree Awardees', quantity: '6', unitCost: '3500', amount: '' },
        { stockProperty: 'AW-2026-04', unit: 'set', description: 'Custom Laser Seal Engraving & Velvet Presentation Cases', quantity: '20', unitCost: '160', amount: '' },
        { stockProperty: 'SVC-2026-04', unit: 'lot', description: 'Insured Courier Delivery & Assay Certification (PO#26-05-265A)', quantity: '1', unitCost: '2000', amount: '' },
      ],
    },
    {
      poNo: '26-03-102',
      date: '03/18/2026',
      dateOfDelivery: '06/10/2026',
      supplier: 'Bora bora Resort',
      address: 'San Francisco, Agusan del Sur',
      tin: '245-610-812-000',
      modeOfProcurement: 'Small Value Procurement',
      placeOfDelivery: 'Main Campus Conference Hall',
      orsBursNo: '2026-06-0623',
      orsBursDate: '06/11/2026',
      amount: '104400',
      checkNo: '1006',
      dvNo: '26-06-0781',
      prNo: '26-02-054',
      prDate: '02/24/2026',
      officeSection: 'Office of the University President',
      rcc: '10-001-02',
      purpose: 'Catering services for official university conferences, planning workshops, and institutional activities (PO#26-03-102 / Ck#1006).',
      items: [
        { stockProperty: 'CAT-2026-01A', unit: 'pax', description: 'Plated Buffet Lunch for Institutional Conference (Ref: Ck#1006)', quantity: '120', unitCost: '450', amount: '' },
        { stockProperty: 'CAT-2026-01B', unit: 'pax', description: 'Morning Snacks & Coffee Service', quantity: '120', unitCost: '150', amount: '' },
        { stockProperty: 'CAT-2026-01C', unit: 'pax', description: 'Afternoon Snacks & Refreshments', quantity: '120', unitCost: '150', amount: '' },
        { stockProperty: 'CAT-2026-01D', unit: 'pax', description: 'VIP Guests & Resource Speakers Special Meals', quantity: '12', unitCost: '700', amount: '' },
        { stockProperty: 'CAT-2026-01E', unit: 'lot', description: 'Banquet Hall Setup, Tableware & Service Crew', quantity: '1', unitCost: '6000', amount: '' },
      ],
    },
    {
      poNo: '26-05-220',
      date: '05/28/2026',
      dateOfDelivery: '06/10/2026',
      supplier: 'Emcorrect, Inc.',
      address: 'Cagayan de Oro City, Misamis Oriental',
      tin: '004-812-390-000',
      modeOfProcurement: 'Small Value Procurement',
      placeOfDelivery: 'Supply & Property Unit, Main Building',
      orsBursNo: '2026-06-0652',
      orsBursDate: '06/08/2026',
      amount: '41200',
      checkNo: '1007',
      dvNo: '26-06-0793',
      prNo: '26-05-118',
      prDate: '05/14/2026',
      officeSection: 'Supply & Property Management Unit',
      rcc: '10-001-02',
      purpose: 'Procurement of energy-efficient inverter refrigerator and power protection accessories (PO#26-05-220 / Ck#1007).',
      items: [
        { stockProperty: 'EQ-2026-014', unit: 'unit', description: 'Refrigerator Inverter, 12 cu.ft., Two-Door No-Frost (Ref: Ck#1007 / DV 26-06-0793)', quantity: '1', unitCost: '32500', amount: '' },
        { stockProperty: 'EQ-2026-015', unit: 'pc', description: 'Heavy Duty Automatic Voltage Regulator, 1500VA Servo-Motor Type', quantity: '1', unitCost: '2800', amount: '' },
        { stockProperty: 'EQ-2026-016', unit: 'pc', description: 'Industrial Surge Protector Power Strip, 6-Outlet with Breaker', quantity: '2', unitCost: '950', amount: '' },
        { stockProperty: 'EQ-2026-017', unit: 'pc', description: 'Stainless Steel Anti-Vibration Refrigerator Stand', quantity: '1', unitCost: '2000', amount: '' },
        { stockProperty: 'SVC-2026-01', unit: 'lot', description: 'Delivery, Installation, Calibration & 2-Year Warranty Commissioning', quantity: '1', unitCost: '2000', amount: '' },
      ],
    },
    {
      poNo: '26-05-263',
      date: '05/29/2026',
      dateOfDelivery: '06/11/2026',
      supplier: 'U and I Catering Services',
      address: 'Bunawan, Agusan del Sur',
      tin: '318-774-205-000',
      modeOfProcurement: 'Small Value Procurement',
      placeOfDelivery: 'Admin Conference Room',
      orsBursNo: '2026-06-0622',
      orsBursDate: '06/11/2026',
      amount: '2000',
      checkNo: '1008',
      dvNo: '26-06-0780',
      prNo: '26-05-139',
      prDate: '05/20/2026',
      officeSection: 'Technical-Vocational Coordination Office',
      rcc: '10-001-01',
      purpose: 'Catering services for official TESDA assessment and accreditation visit (PO#26-05-263 / Ck#1008).',
      items: [
        { stockProperty: 'CAT-2026-02A', unit: 'pax', description: 'Working Lunch Box for TESDA Assessors (Ref: Ck#1008)', quantity: '5', unitCost: '160', amount: '' },
        { stockProperty: 'CAT-2026-02B', unit: 'pax', description: 'AM Snacks & Brewed Coffee', quantity: '5', unitCost: '100', amount: '' },
        { stockProperty: 'CAT-2026-02C', unit: 'pax', description: 'PM Snacks & Refreshments', quantity: '5', unitCost: '80', amount: '' },
        { stockProperty: 'CAT-2026-02D', unit: 'btl', description: 'Bottled Mineral Water & Juice Pack', quantity: '5', unitCost: '40', amount: '' },
        { stockProperty: 'CAT-2026-02E', unit: 'lot', description: 'Serving Packaging & Delivery Fee', quantity: '1', unitCost: '100', amount: '' },
      ],
    },
    {
      poNo: '26-03-107',
      date: '03/19/2026',
      dateOfDelivery: '06/11/2026',
      supplier: 'U and I Catering Services',
      address: 'Bunawan, Agusan del Sur',
      tin: '318-774-205-000',
      modeOfProcurement: 'Small Value Procurement',
      placeOfDelivery: 'GAD Resource Center',
      orsBursNo: '2026-06-0624',
      orsBursDate: '06/11/2026',
      amount: '4300',
      checkNo: '1009',
      dvNo: '26-06-0783',
      prNo: '26-02-058',
      prDate: '02/26/2026',
      officeSection: 'Gender and Development (GAD) Office',
      rcc: '10-001-01',
      purpose: "Catering services for 2026 Women's Month symposium and committee sessions (PO#26-03-107 / Ck#1009).",
      items: [
        { stockProperty: 'CAT-2026-03A', unit: 'pax', description: "Lunch Packs for 2026 Women's Month Committee (Ref: Ck#1009)", quantity: '10', unitCost: '220', amount: '' },
        { stockProperty: 'CAT-2026-03B', unit: 'pax', description: 'AM Pastries & Hot Beverages', quantity: '10', unitCost: '90', amount: '' },
        { stockProperty: 'CAT-2026-03C', unit: 'pax', description: 'PM Snacks & Iced Tea', quantity: '10', unitCost: '60', amount: '' },
        { stockProperty: 'CAT-2026-03D', unit: 'btl', description: 'Distilled Water & Utensil Pack', quantity: '10', unitCost: '40', amount: '' },
        { stockProperty: 'CAT-2026-03E', unit: 'lot', description: 'Buffet Table Service & Delivery', quantity: '1', unitCost: '200', amount: '' },
      ],
    },
    {
      poNo: '26-04-151',
      date: '04/20/2026',
      dateOfDelivery: '06/15/2026',
      supplier: 'SK Auto Parts Trading',
      address: 'Butuan City, Agusan del Norte',
      tin: '294-118-502-000',
      modeOfProcurement: 'Small Value Procurement',
      placeOfDelivery: 'Motorpool & General Services Section',
      orsBursNo: '2026-06-0675',
      orsBursDate: '06/16/2026',
      amount: '20100',
      checkNo: '1013',
      dvNo: '26-06-0834',
      prNo: '26-04-089',
      prDate: '04/12/2026',
      officeSection: 'Motorpool & General Services Section',
      rcc: '10-001-03',
      purpose: 'Replacement engine parts for preventive maintenance and repair of service vehicle assigned to field monitoring (PO#26-04-151 / Ck#1013).',
      items: [
        { stockProperty: 'SP-0101', unit: 'set', description: 'Engine Overhaul Gasket Set (Diesel Utility Vehicle)', quantity: '2', unitCost: '4000', amount: '' },
        { stockProperty: 'SP-0104', unit: 'pc', description: 'Fuel Injector Nozzle Assembly', quantity: '4', unitCost: '1500', amount: '' },
        { stockProperty: 'SP-0109', unit: 'pc', description: 'Heavy Duty Timing Belt & Tensioner Kit', quantity: '1', unitCost: '2900', amount: '' },
        { stockProperty: 'SP-0112', unit: 'set', description: 'Diesel Oil & Fuel Filter Maintenance Kit', quantity: '2', unitCost: '1000', amount: '' },
        { stockProperty: 'SP-0115', unit: 'btl', description: 'Radiator Coolant Concentrate & Alternator Drive Belt', quantity: '2', unitCost: '600', amount: '' },
      ],
    },
    {
      poNo: '26-03-106',
      date: '03/19/2026',
      dateOfDelivery: '06/15/2026',
      supplier: 'U and I Catering Services',
      address: 'Bunawan, Agusan del Sur',
      tin: '318-774-205-000',
      modeOfProcurement: 'Small Value Procurement',
      placeOfDelivery: 'University Gymnasium',
      orsBursNo: '2026-06-0606',
      orsBursDate: '06/16/2026',
      amount: '42800',
      checkNo: '1014',
      dvNo: '26-06-0787',
      prNo: '26-02-057',
      prDate: '02/26/2026',
      officeSection: 'Gender and Development (GAD) Office',
      rcc: '10-001-01',
      purpose: "Catering services for 2026 Women's Month culminating celebration (PO#26-03-106 / Ck#1014).",
      items: [
        { stockProperty: 'CAT-2026-04A', unit: 'pax', description: "Main Lunch Catering for 2026 Women's Month Culmination (Ref: Ck#1014)", quantity: '80', unitCost: '280', amount: '' },
        { stockProperty: 'CAT-2026-04B', unit: 'pax', description: 'Morning Snacks & Refreshments', quantity: '80', unitCost: '100', amount: '' },
        { stockProperty: 'CAT-2026-04C', unit: 'pax', description: 'Afternoon Snacks & Dessert', quantity: '80', unitCost: '90', amount: '' },
        { stockProperty: 'CAT-2026-04D', unit: 'btl', description: 'Drinking Water & Beverage Station', quantity: '80', unitCost: '40', amount: '' },
        { stockProperty: 'CAT-2026-04E', unit: 'lot', description: 'Gymnasium Buffet Setup & Catering Staff', quantity: '1', unitCost: '2000', amount: '' },
      ],
    },
  ];

  function buildPoSample(p) {
    const dv = RCI_CHECKS.find((x) => x.checkNo === p.checkNo);
    return {
      entityName: ENTITY_NAME,
      supplier: p.supplier,
      address: p.address,
      tin: p.tin,
      poNo: p.poNo,
      linkedPrNo: p.prNo || '',
      linkedDvNo: dv ? dv.dvNo : '',
      date: p.date,
      modeOfProcurement: p.modeOfProcurement,
      placeOfDelivery: p.placeOfDelivery,
      dateOfDelivery: p.dateOfDelivery,
      deliveryTerm: '15 Calendar Days upon receipt of PO',
      paymentTerm: 'Check upon full delivery & inspection',
      items: p.items.map((it) => Object.assign({}, it)),
      wordsManual: false,
      supplierName: p.supplier.toUpperCase() + ' REPRESENTATIVE',
      supplierDate: p.date,
      officialName: 'ENGR. ROBERTO L. MENDOZA',
      officialDesignation: 'University President / Authorized Official',
      fundCluster: FUND_CLUSTER,
      fundsAvailable: '₱' + Number(p.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      accountantName: 'ELENA R. VILLANUEVA, CPA',
      orsBursNo: p.orsBursNo,
      orsBursDate: p.orsBursDate,
      orsBursAmount: Number(p.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    };
  }

  function buildPrSample(p) {
    const po = PO_PRESETS.find((x) => x.checkNo === p.checkNo);
    const dv = RCI_CHECKS.find((x) => x.checkNo === p.checkNo);
    return {
      entityName: ENTITY_NAME,
      fundCluster: FUND_CLUSTER,
      officeSection: p.officeSection,
      prNo: p.prNo,
      rcc: p.rcc,
      date: p.prDate,
      linkedPoNo: po ? po.poNo : '',
      linkedDvNo: dv ? dv.dvNo : '',
      items: p.items.map((it) => ({
        stockNo: it.stockProperty,
        unit: it.unit,
        description: it.description,
        quantity: it.quantity,
        unitCost: it.unitCost,
        totalCost: '',
      })),
      purpose: p.purpose,
      reqName: 'CARLOS A. REYES',
      reqDesignation: 'Administrative Officer IV',
      appName: 'ENGR. ROBERTO L. MENDOZA',
      appDesignation: 'University President / Authorized Official',
    };
  }

  function buildRciSample(subsetChecks, reportNoSuffix, periodLabel) {
    const list = Array.isArray(subsetChecks) && subsetChecks.length ? subsetChecks : RCI_CHECKS;
    const total = list.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    return {
      periodCovered: periodLabel || 'June 1-30, 2026',
      entityName: ENTITY_NAME,
      fundCluster: FUND_CLUSTER,
      bankAccountNo: '2452-9000-00',
      reportNo: '2026-06-06' + (reportNoSuffix || ''),
      sheetNo: '1',
      items: list.map((row) => ({
        checkDate: row.date.replace(/^0/, '').replace(/\/0(\d)/g, '/$1'),
        serialNo: row.checkNo,
        dvPayrollNo: row.dvNo,
        orsBursNo: row.orsBursNo,
        payee: row.payee,
        uacsCode: row.uacsCode,
        natureOfPayment: row.nature,
        amount: row.amount,
      })),
      grandTotal: total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      certifierName: 'MARIA CLARA D. SANTOS',
      certifierPosition: 'Cashier III / Disbursing Officer',
    };
  }

  function buildFeaturedDvSample() {
    const base = buildDvSample(RCI_CHECKS[3], 3);
    base.items = [
      { particulars: '14K Gold-Plated Service Rings — 25-Year Retiree Awardees (6 pcs @ ₱4,800)', rc: '10-001-01', mfoPap: '310100100001000', amount: '28800' },
      { particulars: '14K Gold-Plated Service Rings — 20-Year Retiree Awardees (8 pcs @ ₱4,500)', rc: '10-001-01', mfoPap: '310100100001000', amount: '36000' },
      { particulars: '14K Gold-Plated Service Rings — 15-Year Retiree Awardees (6 pcs @ ₱3,500)', rc: '10-001-01', mfoPap: '310100100001000', amount: '21000' },
      { particulars: 'Custom Laser Seal Engraving & Velvet Presentation Cases (20 sets)', rc: '10-001-01', mfoPap: '310100100001000', amount: '3200' },
      { particulars: 'Insured Courier Delivery & Assay Certification (PO#26-05-265A / Ck#1004)', rc: '10-001-01', mfoPap: '310100100001000', amount: '2000' },
    ];
    return base;
  }

  function buildJevSample(jevNo, date, subsetChecks) {
    const rows = subsetChecks.map((r) => ({
      rc: r.rc,
      accountsExplanation: r.accountTitle + ' (Ck#' + r.checkNo + ' ' + r.payee + ' — ' + r.nature + ')',
      uacsCode: r.uacsCode || '20201010-00',
      debit: r.amount,
      credit: '',
    }));
    if (subsetChecks.length === 3) {
      const firstTwo = Number(subsetChecks[0].amount) + Number(subsetChecks[1].amount);
      const third = Number(subsetChecks[2].amount);
      rows.push({
        rc: '10-001-01',
        accountsExplanation: 'Cash - Modified Disbursement System (MDS), Regular (Checks #' + subsetChecks[0].checkNo + '–#' + subsetChecks[1].checkNo + ')',
        uacsCode: '10104040-00',
        debit: '',
        credit: String(firstTwo),
      });
      rows.push({
        rc: '10-001-01',
        accountsExplanation: 'Cash - Modified Disbursement System (MDS), Regular (Check #' + subsetChecks[2].checkNo + ')',
        uacsCode: '10104040-00',
        debit: '',
        credit: String(third),
      });
    } else {
      const total = subsetChecks.reduce((sum, r) => sum + Number(r.amount || 0), 0);
      const firstCk = subsetChecks[0].checkNo;
      const lastCk = subsetChecks[subsetChecks.length - 1].checkNo;
      rows.push({
        rc: '10-001-01',
        accountsExplanation: 'Cash - Modified Disbursement System (MDS), Regular (Checks #' + firstCk + '–#' + lastCk + ')',
        uacsCode: '10104040-00',
        debit: '',
        credit: String(total),
      });
    }
    return {
      entityName: ENTITY_NAME,
      fundCluster: FUND_CLUSTER,
      jevNo: jevNo,
      date: date,
      items: rows,
      preparedBy: 'ANA LIZA M. CRUZ',
      certifiedBy: 'ELENA R. VILLANUEVA, CPA',
    };
  }

  const SAMPLE_DATA = {
    appendix61: buildPoSample(PO_PRESETS[2]), // PO#26-05-220 Emcorrect, Inc. (5 rows = 41,200)
    appendix60: buildPrSample(PO_PRESETS[5]), // PR#26-04-089 Engine Parts (5 rows = 20,100)
    appendix32: buildFeaturedDvSample(),    // DV#26-06-0782 Suarez Sister Metal Arts (5 rows = 91,000)

    appendix36: {
      entityName: ENTITY_NAME, fundCluster: '01', jevNo: '2026-12-0804', date: '12/10/2026',
      items: [
        { rc: '10-003-02', accountsExplanation: 'Office Supplies Expenses', uacsCode: '50203010-00', debit: '6800' },
        { rc: '10-003-02', accountsExplanation: 'Office Supplies Inventory', uacsCode: '10404010-00', credit: '6800' },
        { accountsExplanation: 'Issuance of 25 reams of A4 paper to the Registrar and 15 to Accounting per RIS 26-381 and 26-386.' },
      ],
    },
    appendix44: {
      entityName: ENTITY_NAME, fundCluster: '01', periodCovered: 'December 2–4, 2026',
      serialNo: 'LR-26-1208', date: '12/07/2026', rcc: '10-002-04',
      dvNo: '26-12-1562', dvDate: '12/01/2026', cashAdvanceAmount: '12000',
      refundedAmount: '650', orNo: '26-0864', orDate: '12/07/2026', jevNo: '2026-12-0798',
      items: [
        { particulars: 'Round-trip transportation for field validation in Prosperidad', amount: '3750' },
        { particulars: 'Accommodation for two staff, two nights', amount: '5600' },
        { particulars: 'Meals and incidental expenses during site visits', amount: '2000' },
      ],
    },
    appendix58: {
      entityName: ENTITY_NAME, fundCluster: '01', item: 'A4 copy paper', stockNo: 'OS-0042',
      description: '80 gsm, white, 500 sheets per ream', uom: 'ream', reorderPoint: '25',
      items: [
        { date: '12/02/2026', reference: 'IAR 26-242', recQty: '100' },
        { date: '12/04/2026', reference: 'RIS 26-381', issQty: '25', issOffice: 'Registrar' },
        { date: '12/10/2026', reference: 'RIS 26-386', issQty: '15', issOffice: 'Accounting', daysToConsume: '30' },
      ],
    },
    appendix57: {
      entityName: ENTITY_NAME, fundCluster: '01', item: 'A4 copy paper', itemCode: 'OS-0042',
      description: '80 gsm, white, 500 sheets per ream', uom: 'ream', reorderPoint: '25',
      items: [
        { date: '12/02/2026', reference: 'IAR 26-242', recQty: '100', recUnitCost: '170' },
        { date: '12/04/2026', reference: 'RIS 26-381', issQty: '25' },
        { date: '12/10/2026', reference: 'RIS 26-386', issQty: '15', daysToConsume: '30' },
      ],
    },
    appendix5: {
      entityName: ENTITY_NAME, fundCluster: '01', accountTitle: 'Office Supplies Inventory', uacsCode: '10404010-00',
      items: [
        { date: '12/02/2026', particulars: 'Received 100 reams of A4 paper at ₱170 per ream', ref: 'IAR 26-242', debit: '17000' },
        { date: '12/10/2026', particulars: 'Issued 40 reams to Registrar and Accounting', ref: '2026-12-0804', credit: '6800' },
      ],
    },
    appendix6: {
      entityName: ENTITY_NAME, fundCluster: '01', accountOf: 'Field validation travel advance',
      officeAddress: 'Extension Services, Main Campus', glCode: '19901040-00', slCode: 'TRV-26-1208',
      items: [
        { date: '12/01/2026', particulars: 'Cash advance for field validation in Prosperidad', ref: 'DV 26-12-1562', debit: '12000' },
        { date: '12/07/2026', particulars: 'Travel expenses per LR-26-1208', ref: '2026-12-0798', credit: '11350' },
        { date: '12/07/2026', particulars: 'Return of unused cash advance', ref: 'OR 26-0864', credit: '650' },
      ],
    },
  };

  const SAMPLE_RECORDS = [
    // 18 Disbursement Vouchers (Checks #1001 to #1018)
    ...RCI_CHECKS.map((row, idx) => ({
      formId: 'appendix32',
      label: 'DV #' + row.dvNo + ' (Ck#' + row.checkNo + ') - ' + row.payee,
      savedAt: row.date,
      data: idx === 3 ? buildFeaturedDvSample() : buildDvSample(row, idx),
    })),
    // 7 Purchase Orders referenced in the Report of Checks Issued
    ...PO_PRESETS.map((p) => ({
      formId: 'appendix61',
      label: 'PO #' + p.poNo + ' (Ck#' + p.checkNo + ') - ' + p.supplier,
      savedAt: p.date,
      data: buildPoSample(p),
    })),
    // 7 Purchase Requests corresponding to those Purchase Orders
    ...PO_PRESETS.map((p) => ({
      formId: 'appendix60',
      label: 'PR #' + p.prNo + ' (PO #' + p.poNo + ') - ' + p.supplier,
      savedAt: p.prDate,
      data: buildPrSample(p),
    })),
  ];

  global.GAM_SAMPLE_DATA = SAMPLE_DATA;
  global.GAM_SAMPLE_RECORDS = SAMPLE_RECORDS;
  global.GAM_SAMPLE_SETS = {};
})(window);
