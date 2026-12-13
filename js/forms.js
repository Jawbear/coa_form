(function (global) {
  'use strict';

  const { esc, parseNum, formatMoney, formatQty, formatNumberInput, formatMoneyInput, amountToPesoWords } = global.GamUtils;

  function makeRows(count, factory) {
    const arr = [];
    for (let i = 0; i < count; i++) arr.push(factory());
    return arr;
  }

  function isQtyField(path) {
    return /(^|\.)(quantity|qty|recQty|issQty|balQty)$/i.test(String(path || ''));
  }

  function renderTextInput(path, value, opts) {
    const o = opts || {};
    const cls = ['f-input', o.className || ''].filter(Boolean).join(' ');
    const ro = o.readonly ? ' readonly' : '';
    const ph = o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '';
    const extra = o.extra || '';
    let display = value || '';
    if (/\bright\b/.test(cls)) {
      display = isQtyField(path) ? formatNumberInput(value) : formatMoneyInput(value);
    }
    return (
      '<input type="text" class="' + cls + '" data-path="' + esc(path) + '" value="' + esc(display) + '"' +
      ph + ro + extra + ' />'
    );
  }

  function renderTextarea(path, value, opts) {
    const o = opts || {};
    const cls = ['f-textarea', o.className || ''].filter(Boolean).join(' ');
    const ph = o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '';
    const rows = o.rows || 1;
    return (
      '<textarea class="' + cls + '" rows="' + rows + '" data-path="' + esc(path) + '"' + ph + '>' +
      esc(value || '') +
      '</textarea>'
    );
  }

  function renderDateInput(path, value, opts) {
    const o = opts || {};
    const cls = ['f-input', o.className || ''].filter(Boolean).join(' ');
    const ro = o.readonly ? ' readonly' : '';
    const extra = o.extra || '';
    return (
      '<input type="date" class="' + cls + '" data-path="' + esc(path) + '" value="' + esc(value || '') + '"' +
      ro + extra + ' />'
    );
  }

  function renderSelect(path, value, options, opts) {
    const o = opts || {};
    const cls = ['f-input', o.className || ''].filter(Boolean).join(' ');
    const ro = o.readonly ? ' disabled' : '';
    const selected = value === null || value === undefined ? '' : String(value);
    const list = Array.isArray(options) ? options.slice() : [];
    if (selected !== '' && list.indexOf(selected) === -1) {
      list.unshift(selected);
    }
    return (
      '<select class="' + cls + '" data-path="' + esc(path) + '"' + ro + '>' +
      list
        .map(function (opt) {
          const optValue = typeof opt === 'object' ? opt.value : opt;
          const optLabel = typeof opt === 'object' ? opt.label : opt;
          return (
            '<option value="' + esc(optValue) + '"' +
            (String(optValue) === selected ? ' selected' : '') +
            '>' + esc(optLabel) + '</option>'
          );
        })
        .join('') +
      '</select>'
    );
  }

  function renderCheckbox(path, checked, labelText) {
    return (
      '<label class="check-item">' +
      '<input type="checkbox" data-path="' + esc(path) + '"' + (checked ? ' checked' : '') + ' />' +
      '<span>' + esc(labelText) + '</span>' +
      '</label>'
    );
  }

  function renderRowDelete(tableKey, index) {
    return (
      '<td class="row-action-col no-print">' +
      '<button type="button" class="row-del-btn" data-del-table="' + esc(tableKey) + '" data-del-idx="' + index + '" title="Remove row">&times;</button>' +
      '</td>'
    );
  }

  const appendix61 = {
    id: 'appendix61',
    appendix: 'Appendix 61',
    title: 'Purchase Order',
    category: 'Procurement',
    defaultPaper: 'A4',
    defaultOrientation: 'portrait',
    rowFactory: () => ({
      stockProperty: '',
      unit: '',
      description: '',
      quantity: '',
      unitCost: '',
      amount: '',
    }),
    createInitialState(defaults) {
      return {
        entityName: (defaults && defaults.entityName) || '',
        supplier: '',
        address: '',
        tin: '',
        poNo: '',
        linkedPrNo: '',
        linkedDvNo: '',
        date: '',
        modeOfProcurement: '',
        placeOfDelivery: '',
        dateOfDelivery: '',
        deliveryTerm: '',
        paymentTerm: '',
        items: makeRows(16, appendix61.rowFactory),
        totalAmount: '',
        totalAmountWords: '',
        wordsManual: false,
        supplierName: '',
        supplierDate: '',
        officialName: '',
        officialDesignation: '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        fundsAvailable: '',
        accountantName: '',
        orsBursNo: '',
        orsBursDate: '',
        orsBursAmount: '',
      };
    },
    recalculate(state) {
      let total = 0;
      let hasItems = false;
      state.items.forEach((row) => {
        const qty = parseNum(row.quantity);
        const cost = parseNum(row.unitCost);
        if (qty !== null && cost !== null) {
          const amt = qty * cost;
          row.amount = formatMoney(amt);
          total += amt;
          hasItems = true;
        } else {
          const manualAmt = parseNum(row.amount);
          if (manualAmt !== null) {
            total += manualAmt;
            hasItems = true;
          } else if (qty === null || cost === null) {
            if (!row.quantity && !row.unitCost) row.amount = '';
          }
        }
      });
      state.totalAmount = hasItems ? formatMoney(total) : '';
      if (!state.wordsManual) {
        state.totalAmountWords = hasItems && total > 0 ? amountToPesoWords(total) : '';
      }
      return hasItems
        ? { type: 'info', text: 'Purchase Order Total: ₱' + formatMoney(total) }
        : null;
    },
    render(state, autoCalc) {
      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td>' + renderTextInput('items.' + idx + '.stockProperty', row.stockProperty, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.unit', row.unit, { className: 'center' }) + '</td>' +
            '<td>' + renderTextarea('items.' + idx + '.description', row.description) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.quantity', row.quantity, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.unitCost', row.unitCost, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.amount', row.amount, { className: 'right' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form appendix61-form">' +
        '<div class="coa-appendix-tag">Appendix 61</div>' +
        '<div class="coa-title">PURCHASE ORDER</div>' +
        '<div class="coa-subtitle-center">' +
        renderTextInput('entityName', state.entityName, { className: 'center bold', placeholder: 'Entity Name' }) +
        '</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:11.5%" />' +
        '<col style="width:12.5%" />' +
        '<col style="width:32%" />' +
        '<col style="width:11.5%" />' +
        '<col style="width:11.5%" />' +
        '<col style="width:16%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<tbody>' +
        '<tr>' +
        '<td colspan="3" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label">Supplier :</span>' + renderTextInput('supplier', state.supplier, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Address :</span>' + renderTextInput('address', state.address, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">TIN :</span>' + renderTextInput('tin', state.tin, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">PR Ref. No. :</span>' + renderTextInput('linkedPrNo', state.linkedPrNo, { className: 'line-input', placeholder: 'linked Purchase Request' }) + '</div>' +
        '</td>' +
        '<td colspan="3" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label">P.O. No. :</span>' + renderTextInput('poNo', state.poNo, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Date :</span>' + renderTextInput('date', state.date, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Mode of Procurement :</span>' + renderTextInput('modeOfProcurement', state.modeOfProcurement, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top">' +
        '<td colspan="6" class="cell-pad">' +
        '<div>Gentlemen:</div>' +
        '<div style="padding-left:20px;">Please furnish this Office the following articles subject to the terms and conditions contained herein:</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top section-heavy-bottom">' +
        '<td colspan="3" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label">Place of Delivery :</span>' + renderTextInput('placeOfDelivery', state.placeOfDelivery, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Date of Delivery :</span>' + renderTextInput('dateOfDelivery', state.dateOfDelivery, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td colspan="3" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label">Delivery Term :</span>' + renderTextInput('deliveryTerm', state.deliveryTerm, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Payment Term :</span>' + renderTextInput('paymentTerm', state.paymentTerm, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '<tbody>' +
        '<tr class="column-header-row">' +
        '<th>Stock/<br/>Property No.</th>' +
        '<th>Unit</th>' +
        '<th>Description</th>' +
        '<th>Quantity</th>' +
        '<th>Unit Cost</th>' +
        '<th>Amount</th>' +
        '<th class="row-action-col no-print"></th>' +
        '</tr>' +
        rowsHtml +
        '<tr class="section-heavy-top">' +
        '<td colspan="6" class="cell-pad">' +
        '<div class="field-row">' +
        '<span class="field-label"><strong>(Total Amount in Words)</strong></span>' +
        renderTextInput('totalAmountWords', state.totalAmountWords, { className: 'bold' }) +
        '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top avoid-break">' +
        '<td colspan="6" class="cell-pad">' +
        '<div style="padding-left:22px;margin-bottom:8px;">In case of failure to make the full delivery within the time specified above, a penalty of one-tenth (1/10) of one percent for every day of delay shall be imposed on the undelivered item/s.</div>' +
        '<div style="display:flex;gap:16px;padding:4px 8px;">' +
        '<div style="flex:1;">' +
        '<div>Conforme:</div>' +
        '<div class="sig-block">' +
        '<div class="sig-line-wrap">' + renderTextInput('supplierName', state.supplierName, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Signature over Printed Name of Supplier</div>' +
        '<div class="sig-subline-wrap">' + renderTextInput('supplierDate', state.supplierDate, { className: 'center' }) + '</div>' +
        '<div class="sig-caption">Date</div>' +
        '</div>' +
        '</div>' +
        '<div style="flex:1;">' +
        '<div>Very truly yours,</div>' +
        '<div class="sig-block">' +
        '<div class="sig-line-wrap">' + renderTextInput('officialName', state.officialName, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Signature over Printed Name of Authorized Official</div>' +
        '<div class="sig-subline-wrap">' + renderTextInput('officialDesignation', state.officialDesignation, { className: 'center' }) + '</div>' +
        '<div class="sig-caption">Designation</div>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top avoid-break">' +
        '<td colspan="3" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label"><strong>Fund Cluster :</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Funds Available :</strong></span>' + renderTextInput('fundsAvailable', state.fundsAvailable, { className: 'line-input' }) + '</div>' +
        '<div class="sig-block">' +
        '<div class="sig-line-wrap">' + renderTextInput('accountantName', state.accountantName, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Signature over Printed Name of Chief Accountant/Head of Accounting Division/Unit</div>' +
        '</div>' +
        '</td>' +
        '<td colspan="3" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label"><strong>ORS/BURS No. :</strong></span>' + renderTextInput('orsBursNo', state.orsBursNo, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Date of the ORS/BURS:</strong></span>' + renderTextInput('orsBursDate', state.orsBursDate, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Amount :</strong></span>' + renderTextInput('orsBursAmount', state.orsBursAmount, { className: 'line-input right' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>DV Ref. No. :</strong></span>' + renderTextInput('linkedDvNo', state.linkedDvNo, { className: 'line-input', placeholder: 'linked DV' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix60 = {
    id: 'appendix60',
    appendix: 'Appendix 60',
    title: 'Purchase Request',
    category: 'Procurement',
    defaultPaper: 'A4',
    defaultOrientation: 'portrait',
    rowFactory: () => ({
      stockNo: '',
      unit: '',
      description: '',
      quantity: '',
      unitCost: '',
      totalCost: '',
    }),
    createInitialState(defaults) {
      return {
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        officeSection: '',
        prNo: '',
        rcc: '',
        date: '',
        linkedPoNo: '',
        linkedDvNo: '',
        items: makeRows(22, appendix60.rowFactory),
        purpose: '',
        reqName: '',
        reqDesignation: '',
        appName: '',
        appDesignation: '',
      };
    },
    recalculate(state) {
      let total = 0;
      let hasItems = false;
      state.items.forEach((row) => {
        const qty = parseNum(row.quantity);
        const cost = parseNum(row.unitCost);
        if (qty !== null && cost !== null) {
          const amt = qty * cost;
          row.totalCost = formatMoney(amt);
          total += amt;
          hasItems = true;
        } else {
          const manual = parseNum(row.totalCost);
          if (manual !== null) {
            total += manual;
            hasItems = true;
          } else if (!row.quantity && !row.unitCost) {
            row.totalCost = '';
          }
        }
      });
      return hasItems
        ? { type: 'info', text: 'Purchase Request Total Estimated Cost: ₱' + formatMoney(total) }
        : null;
    },
    render(state, autoCalc) {
      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td>' + renderTextInput('items.' + idx + '.stockNo', row.stockNo, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.unit', row.unit, { className: 'center' }) + '</td>' +
            '<td>' + renderTextarea('items.' + idx + '.description', row.description) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.quantity', row.quantity, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.unitCost', row.unitCost, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.totalCost', row.totalCost, { className: 'right' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form appendix60-form">' +
        '<div class="coa-appendix-tag">Appendix 60</div>' +
        '<div class="coa-title">PURCHASE REQUEST</div>' +
        '<div class="unboxed-meta">' +
        '<div class="meta-left"><div class="field-row"><span class="field-label"><strong>Entity Name:</strong></span>' + renderTextInput('entityName', state.entityName, { className: 'line-input bold' }) + '</div></div>' +
        '<div class="meta-right"><div class="field-row"><span class="field-label"><strong>Fund Cluster:</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input' }) + '</div></div>' +
        '</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:14%" />' +
        '<col style="width:11%" />' +
        '<col style="width:33%" />' +
        '<col style="width:14%" />' +
        '<col style="width:13%" />' +
        '<col style="width:15%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<thead>' +
        '<tr>' +
        '<td colspan="2" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label">Office/Section :</span>' + renderTextInput('officeSection', state.officeSection, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td colspan="2" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label"><strong>PR No.:</strong></span>' + renderTextInput('prNo', state.prNo, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td colspan="2" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label"><strong>Date:</strong></span>' + renderTextInput('date', state.date, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<td colspan="4" class="cell-pad top">' +
        '<div style="display:flex;gap:12px;align-items:baseline;">' +
        '<div class="field-row" style="flex:1.35;min-width:0;">' +
        '<span class="field-label"><strong>Responsibility Center Code :</strong></span>' + renderTextInput('rcc', state.rcc, { className: 'line-input' }) +
        '</div>' +
        '<div class="field-row" style="flex:1;min-width:0;">' +
        '<span class="field-label"><strong>PO Ref. No.:</strong></span>' + renderTextInput('linkedPoNo', state.linkedPoNo, { className: 'line-input' }) +
        '</div>' +
        '</div>' +
        '</td>' +
        '<td colspan="2" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label"><strong>DV Ref. No.:</strong></span>' + renderTextInput('linkedDvNo', state.linkedDvNo, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top section-heavy-bottom">' +
        '<th>Stock/<br/>Property No.</th>' +
        '<th>Unit</th>' +
        '<th>Item Description</th>' +
        '<th>Quantity</th>' +
        '<th>Unit Cost</th>' +
        '<th>Total Cost</th>' +
        '<th class="row-action-col no-print"></th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' +
        rowsHtml +
        '<tr class="section-heavy-top">' +
        '<td colspan="6" class="cell-pad top">' +
        '<div style="display:flex;align-items:flex-start;gap:6px;">' +
        '<span class="field-label">Purpose:</span>' +
        renderTextarea('purpose', state.purpose, { rows: 3 }) +
        '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top avoid-break">' +
        '<td style="border-bottom:none;"></td>' +
        '<td colspan="2" class="cell-pad">Requested by:</td>' +
        '<td colspan="3" class="cell-pad">Approved by:</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="cell-pad" style="white-space:nowrap;vertical-align:middle;"><span class="pr-sig-label">Signature</span>:</td>' +
        '<td colspan="2" class="cell-pad" style="height:28px;"></td>' +
        '<td colspan="3" class="cell-pad" style="height:28px;"></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="cell-pad" style="white-space:nowrap;vertical-align:middle;"><span class="pr-sig-label">Printed Name</span>:</td>' +
        '<td colspan="2" class="cell-pad" style="vertical-align:middle;">' + renderTextInput('reqName', state.reqName, { className: 'center bold' }) + '</td>' +
        '<td colspan="3" class="cell-pad" style="vertical-align:middle;">' + renderTextInput('appName', state.appName, { className: 'center bold' }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="cell-pad" style="white-space:nowrap;vertical-align:middle;"><span class="pr-sig-label">Designation</span>:</td>' +
        '<td colspan="2" class="cell-pad" style="vertical-align:middle;">' + renderTextInput('reqDesignation', state.reqDesignation, { className: 'center' }) + '</td>' +
        '<td colspan="3" class="cell-pad" style="vertical-align:middle;">' + renderTextInput('appDesignation', state.appDesignation, { className: 'center' }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix57 = {
    id: 'appendix57',
    appendix: 'Appendix 57',
    title: 'Supplies Ledger Card',
    category: 'Inventory',
    defaultPaper: 'A4',
    defaultOrientation: 'landscape',
    rowFactory: () => ({
      date: '',
      reference: '',
      recQty: '',
      recUnitCost: '',
      recTotalCost: '',
      issQty: '',
      issUnitCost: '',
      issTotalCost: '',
      balQty: '',
      balUnitCost: '',
      balTotalCost: '',
      daysToConsume: '',
    }),
    createInitialState(defaults) {
      return {
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        item: '',
        description: '',
        uom: '',
        itemCode: '',
        reorderPoint: '',
        items: makeRows(14, appendix57.rowFactory),
      };
    },
    recalculate(state) {
      let runningQty = 0;
      let runningTotal = 0;
      let runningUnit = 0;
      let hasMovement = false;

      state.items.forEach((row, idx) => {
        const rQty = parseNum(row.recQty);
        const rUnit = parseNum(row.recUnitCost);
        let rTot = parseNum(row.recTotalCost);
        if (rQty !== null && rUnit !== null) {
          rTot = rQty * rUnit;
          row.recTotalCost = formatMoney(rTot);
        }

        const iQty = parseNum(row.issQty);
        let iUnit = parseNum(row.issUnitCost);
        let iTot = parseNum(row.issTotalCost);
        if (iQty !== null) {
          if (iUnit === null && runningUnit > 0) {
            iUnit = runningUnit;
            row.issUnitCost = formatMoney(iUnit);
          }
          if (iUnit !== null) {
            iTot = iQty * iUnit;
            row.issTotalCost = formatMoney(iTot);
          }
        }

        const rowHasActivity = rQty !== null || iQty !== null || rTot !== null || iTot !== null;
        if (rowHasActivity) {
          hasMovement = true;
          runningQty = runningQty + (rQty || 0) - (iQty || 0);
          runningTotal = runningTotal + (rTot || 0) - (iTot || 0);
          runningUnit = runningQty > 0 ? runningTotal / runningQty : 0;
          row.balQty = formatQty(runningQty);
          row.balUnitCost = runningQty > 0 ? formatMoney(runningUnit) : '';
          row.balTotalCost = formatMoney(runningTotal);
        } else if (idx === 0 && parseNum(row.balQty) !== null) {
          hasMovement = true;
          runningQty = parseNum(row.balQty) || 0;
          runningUnit = parseNum(row.balUnitCost) || 0;
          const bTot = parseNum(row.balTotalCost);
          runningTotal = bTot !== null ? bTot : runningQty * runningUnit;
          if (bTot === null && runningQty > 0 && runningUnit > 0) {
            row.balTotalCost = formatMoney(runningTotal);
          }
        } else {
          if (hasMovement && !row.date && !row.reference) {
            row.balQty = '';
            row.balUnitCost = '';
            row.balTotalCost = '';
          }
        }
      });

      if (!hasMovement) return null;
      const rop = parseNum(state.reorderPoint);
      if (rop !== null && runningQty <= rop) {
        return {
          type: 'warn',
          text: 'Stock Alert: Current Balance (' + formatQty(runningQty) + ') is at or below Re-order Point (' + formatQty(rop) + ').',
        };
      }
      return {
        type: 'info',
        text: 'Ending Balance: ' + formatQty(runningQty) + ' | Moving Avg Unit Cost: ₱' + formatMoney(runningUnit) + ' | Total Value: ₱' + formatMoney(runningTotal),
      };
    },
    render(state, autoCalc) {
      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td>' + renderTextInput('items.' + idx + '.date', row.date, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.reference', row.reference) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.recQty', row.recQty, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.recUnitCost', row.recUnitCost, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.recTotalCost', row.recTotalCost, { className: 'right' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.issQty', row.issQty, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.issUnitCost', row.issUnitCost, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.issTotalCost', row.issTotalCost, { className: 'right' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.balQty', row.balQty, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.balUnitCost', row.balUnitCost, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.balTotalCost', row.balTotalCost, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.daysToConsume', row.daysToConsume, { className: 'center' }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form compact-form">' +
        '<div class="coa-appendix-tag">Appendix 57</div>' +
        '<div class="coa-title">SUPPLIES LEDGER CARD</div>' +
        '<div class="unboxed-meta">' +
        '<div class="meta-left"><div class="field-row"><span class="field-label"><strong>Entity Name :</strong></span>' + renderTextInput('entityName', state.entityName, { className: 'line-input bold' }) + '</div></div>' +
        '<div class="meta-right"><div class="field-row"><span class="field-label"><strong>Fund Cluster :</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input' }) + '</div></div>' +
        '</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:8%" />' +
        '<col style="width:11%" />' +
        '<col style="width:6%" /><col style="width:8%" /><col style="width:9%" />' +
        '<col style="width:6%" /><col style="width:8%" /><col style="width:9%" />' +
        '<col style="width:6%" /><col style="width:8%" /><col style="width:10%" />' +
        '<col style="width:11%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<tbody>' +
        '<tr>' +
        '<td colspan="8"><div class="field-row"><span class="field-label">Item :</span>' + renderTextInput('item', state.item) + '</div></td>' +
        '<td colspan="4"><div class="field-row"><span class="field-label">Item Code :</span>' + renderTextInput('itemCode', state.itemCode) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<td colspan="8"><div class="field-row"><span class="field-label">Description :</span>' + renderTextInput('description', state.description) + '</div></td>' +
        '<td colspan="4"><div class="field-row"><span class="field-label">Re-order Point :</span>' + renderTextInput('reorderPoint', state.reorderPoint) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<td colspan="12"><div class="field-row"><span class="field-label">Unit of Measurement :</span>' + renderTextInput('uom', state.uom) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '<thead>' +
        '<tr>' +
        '<th rowspan="2">Date</th>' +
        '<th rowspan="2">Reference</th>' +
        '<th colspan="3"><em>Receipt</em></th>' +
        '<th colspan="3"><em>Issue</em></th>' +
        '<th colspan="3"><em>Balance</em></th>' +
        '<th rowspan="2">No. of<br/>Days to<br/>Consume</th>' +
        '<th rowspan="2" class="row-action-col no-print"></th>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<th>Qty.</th><th>Unit Cost</th><th>Total Cost</th>' +
        '<th>Qty.</th><th>Unit Cost</th><th>Total Cost</th>' +
        '<th>Qty.</th><th>Unit Cost</th><th>Total Cost</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix58 = {
    id: 'appendix58',
    appendix: 'Appendix 58',
    title: 'Stock Card',
    category: 'Inventory',
    defaultPaper: 'A4',
    defaultOrientation: 'portrait',
    rowFactory: () => ({
      date: '',
      reference: '',
      recQty: '',
      issQty: '',
      issOffice: '',
      balQty: '',
      daysToConsume: '',
    }),
    createInitialState(defaults) {
      return {
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        item: '',
        description: '',
        uom: '',
        stockNo: '',
        reorderPoint: '',
        items: makeRows(18, appendix58.rowFactory),
      };
    },
    recalculate(state) {
      let runningQty = 0;
      let hasMovement = false;

      state.items.forEach((row, idx) => {
        const rQty = parseNum(row.recQty);
        const iQty = parseNum(row.issQty);
        if (rQty !== null || iQty !== null) {
          hasMovement = true;
          runningQty = runningQty + (rQty || 0) - (iQty || 0);
          row.balQty = formatQty(runningQty);
        } else if (idx === 0 && parseNum(row.balQty) !== null) {
          hasMovement = true;
          runningQty = parseNum(row.balQty) || 0;
        } else if (hasMovement && !row.date && !row.reference) {
          row.balQty = '';
        }
      });

      if (!hasMovement) return null;
      const rop = parseNum(state.reorderPoint);
      if (rop !== null && runningQty <= rop) {
        return {
          type: 'warn',
          text: 'Stock Alert: Balance (' + formatQty(runningQty) + ') is at or below Re-order Point (' + formatQty(rop) + ').',
        };
      }
      return { type: 'info', text: 'Current Stock Balance: ' + formatQty(runningQty) };
    },
    render(state) {
      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td>' + renderTextInput('items.' + idx + '.date', row.date, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.reference', row.reference) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.recQty', row.recQty, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.issQty', row.issQty, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.issOffice', row.issOffice) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.balQty', row.balQty, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.daysToConsume', row.daysToConsume, { className: 'center' }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form">' +
        '<div class="coa-appendix-tag">Appendix 58</div>' +
        '<div class="coa-title">STOCK CARD</div>' +
        '<div class="unboxed-meta">' +
        '<div class="meta-left"><div class="field-row"><span class="field-label"><strong>Entity Name:</strong></span>' + renderTextInput('entityName', state.entityName, { className: 'line-input bold' }) + '</div></div>' +
        '<div class="meta-right"><div class="field-row"><span class="field-label"><strong>Fund Cluster:</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input' }) + '</div></div>' +
        '</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:11%" />' +
        '<col style="width:14%" />' +
        '<col style="width:10%" />' +
        '<col style="width:10%" />' +
        '<col style="width:27%" />' +
        '<col style="width:12%" />' +
        '<col style="width:16%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<tbody>' +
        '<tr>' +
        '<td colspan="5"><div class="field-row"><span class="field-label">Item :</span>' + renderTextInput('item', state.item) + '</div></td>' +
        '<td colspan="2"><div class="field-row"><span class="field-label">Stock No. :</span>' + renderTextInput('stockNo', state.stockNo) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<td colspan="5"><div class="field-row"><span class="field-label">Description :</span>' + renderTextInput('description', state.description) + '</div></td>' +
        '<td colspan="2"><div class="field-row"><span class="field-label">Re-order Point :</span>' + renderTextInput('reorderPoint', state.reorderPoint) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<td colspan="7"><div class="field-row"><span class="field-label">Unit of Measurement :</span>' + renderTextInput('uom', state.uom) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '<thead>' +
        '<tr>' +
        '<th rowspan="2">Date</th>' +
        '<th rowspan="2">Reference</th>' +
        '<th><em>Receipt</em></th>' +
        '<th colspan="2"><em>Issue</em></th>' +
        '<th><em>Balance</em></th>' +
        '<th rowspan="2">No. of Days to<br/>Consume</th>' +
        '<th rowspan="2" class="row-action-col no-print"></th>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<th>Qty.</th>' +
        '<th>Qty.</th>' +
        '<th>Office</th>' +
        '<th>Qty.</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix44 = {
    id: 'appendix44',
    appendix: 'Appendix 44',
    title: 'Liquidation Report',
    category: 'Disbursement',
    defaultPaper: 'A4',
    defaultOrientation: 'portrait',
    rowFactory: () => ({ particulars: '', amount: '' }),
    createInitialState(defaults) {
      return {
        periodCovered: '',
        serialNo: '',
        date: '',
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        rcc: '',
        items: makeRows(14, appendix44.rowFactory),
        totalSpent: '',
        dvNo: '',
        dvDate: '',
        cashAdvanceAmount: '',
        orNo: '',
        orDate: '',
        refundedAmount: '',
        toBeReimbursed: '',
        claimantName: '',
        claimantDate: '',
        supervisorName: '',
        supervisorDate: '',
        accountantName: '',
        jevNo: '',
        accountantDate: '',
      };
    },
    recalculate(state) {
      let totalSpent = 0;
      let hasItems = false;
      state.items.forEach((row) => {
        const amt = parseNum(row.amount);
        if (amt !== null) {
          totalSpent += amt;
          hasItems = true;
        }
      });

      const ca = parseNum(state.cashAdvanceAmount);
      const ref = parseNum(state.refundedAmount);
      state.totalSpent = hasItems ? formatMoney(totalSpent) : '';

      if (hasItems || ca !== null || ref !== null) {
        const net = totalSpent - (ca || 0) + (ref || 0);
        if (net > 0) {
          state.toBeReimbursed = formatMoney(net);
          return {
            type: 'info',
            text: 'Total Spent: ₱' + formatMoney(totalSpent) + ' | Amount to be Reimbursed: ₱' + formatMoney(net),
          };
        } else if (net < 0) {
          state.toBeReimbursed = '0.00';
          return {
            type: 'warn',
            text: 'Total Spent: ₱' + formatMoney(totalSpent) + ' | Unliquidated Balance to Refund: ₱' + formatMoney(Math.abs(net)),
          };
        } else {
          state.toBeReimbursed = '0.00';
          return { type: 'ok', text: 'Liquidation Balanced (₱0.00 remaining).' };
        }
      }
      state.toBeReimbursed = '';
      return null;
    },
    render(state, autoCalc) {
      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td colspan="2">' + renderTextarea('items.' + idx + '.particulars', row.particulars) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.amount', row.amount, { className: 'right' }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form">' +
        '<div class="coa-appendix-tag">Appendix 44</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:33%" />' +
        '<col style="width:34%" />' +
        '<col style="width:33%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<tbody>' +
        '<tr>' +
        '<td colspan="2" class="cell-pad" style="text-align:center;">' +
        '<div class="coa-title" style="margin-bottom:4px;">LIQUIDATION REPORT</div>' +
        '<div class="field-row" style="justify-content:center;max-width:300px;margin:0 auto;">' +
        '<span class="field-label">Period Covered</span>' +
        renderTextInput('periodCovered', state.periodCovered, { className: 'line-input center' }) +
        '</div>' +
        '</td>' +
        '<td class="cell-pad top">' +
        '<div class="field-row"><span class="field-label">Serial No.:</span>' + renderTextInput('serialNo', state.serialNo, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Date:</span>' + renderTextInput('date', state.date, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top section-heavy-bottom">' +
        '<td colspan="2" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label"><strong>Entity Name :</strong></span>' + renderTextInput('entityName', state.entityName, { className: 'line-input bold' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Fund Cluster :</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="cell-pad top" style="text-align:center;">' +
        '<div>Responsibility Center Code:</div>' +
        renderTextInput('rcc', state.rcc, { className: 'line-input center' }) +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '<thead>' +
        '<tr class="section-heavy-bottom">' +
        '<th colspan="2" style="padding:5px;">PARTICULARS</th>' +
        '<th style="padding:5px;">AMOUNT</th>' +
        '<th class="row-action-col no-print"></th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' +
        rowsHtml +
        '<tr class="section-heavy-top">' +
        '<td colspan="2" class="cell-pad" style="padding-left:28px !important;">TOTAL AMOUNT SPENT</td>' +
        '<td class="cell-pad">' + renderTextInput('totalSpent', state.totalSpent, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<td colspan="2" class="cell-pad">' +
        '<div class="field-row" style="padding-left:24px;">' +
        '<span class="field-label">AMOUNT OF CASH ADVANCE PER DV NO.</span>' +
        '<span style="width:70px;">' + renderTextInput('dvNo', state.dvNo, { className: 'line-input center' }) + '</span>' +
        '<span class="field-label">DTD.</span>' +
        '<span style="width:76px;">' + renderTextInput('dvDate', state.dvDate, { className: 'line-input center' }) + '</span>' +
        '</div>' +
        '</td>' +
        '<td class="cell-pad">' + renderTextInput('cashAdvanceAmount', state.cashAdvanceAmount, { className: 'right' }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<td colspan="2" class="cell-pad">' +
        '<div class="field-row">' +
        '<span class="field-label">AMOUNT REFUNDED PER OR NO.</span>' +
        '<span style="width:76px;">' + renderTextInput('orNo', state.orNo, { className: 'line-input center' }) + '</span>' +
        '<span class="field-label">DTD.</span>' +
        '<span style="width:76px;">' + renderTextInput('orDate', state.orDate, { className: 'line-input center' }) + '</span>' +
        '</div>' +
        '</td>' +
        '<td class="cell-pad">' + renderTextInput('refundedAmount', state.refundedAmount, { className: 'right' }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<td colspan="2" class="cell-pad">AMOUNT TO BE REIMBURSED</td>' +
        '<td class="cell-pad">' + renderTextInput('toBeReimbursed', state.toBeReimbursed, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="cell-pad top">' +
        '<div><strong>[A]</strong> Certified: Correctness of the above data</div>' +
        '<div class="sig-block">' +
        '<div class="sig-line-wrap">' + renderTextInput('claimantName', state.claimantName, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Signature over Printed Name<br/>Claimant</div>' +
        '</div>' +
        '<div class="field-row" style="margin-top:8px;"><span class="field-label">Date:</span>' + renderTextInput('claimantDate', state.claimantDate, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="cell-pad top">' +
        '<div><strong>[B]</strong> Certified: Purpose of travel / cash advance duly accomplished</div>' +
        '<div class="sig-block">' +
        '<div class="sig-line-wrap">' + renderTextInput('supervisorName', state.supervisorName, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Signature over Printed Name<br/>Immediate Supervisor</div>' +
        '</div>' +
        '<div class="field-row" style="margin-top:8px;"><span class="field-label">Date:</span>' + renderTextInput('supervisorDate', state.supervisorDate, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="cell-pad top">' +
        '<div><strong>[C]</strong> Certified: Supporting documents complete and proper</div>' +
        '<div class="sig-block">' +
        '<div class="sig-line-wrap">' + renderTextInput('accountantName', state.accountantName, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Signature over Printed Name<br/>Head, Accounting Division Unit</div>' +
        '</div>' +
        '<div class="field-row" style="margin-top:4px;"><span class="field-label">JEV No.:</span>' + renderTextInput('jevNo', state.jevNo, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Date:</span>' + renderTextInput('accountantDate', state.accountantDate, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix5 = {
    id: 'appendix5',
    appendix: 'Appendix 5',
    title: 'General Ledger',
    category: 'Accounting Ledgers',
    defaultPaper: 'A4',
    defaultOrientation: 'portrait',
    rowFactory: () => ({
      date: '',
      particulars: '',
      ref: '',
      debit: '',
      credit: '',
      balance: '',
    }),
    createInitialState(defaults) {
      return {
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        accountTitle: '',
        uacsCode: '',
        items: makeRows(22, appendix5.rowFactory),
        totalDebit: '',
        totalCredit: '',
        endingBalance: '',
      };
    },
    recalculate(state) {
      let runningBal = 0;
      let totalDebit = 0;
      let totalCredit = 0;
      let hasData = false;

      state.items.forEach((row, idx) => {
        const dr = parseNum(row.debit);
        const cr = parseNum(row.credit);
        if (dr !== null || cr !== null) {
          hasData = true;
          totalDebit += dr || 0;
          totalCredit += cr || 0;
          runningBal = runningBal + (dr || 0) - (cr || 0);
          row.balance = formatMoney(runningBal);
        } else if (idx === 0 && parseNum(row.balance) !== null) {
          hasData = true;
          runningBal = parseNum(row.balance) || 0;
        } else if (hasData && !row.date && !row.particulars && !row.ref) {
          row.balance = '';
        }
      });

      state.totalDebit = hasData ? formatMoney(totalDebit) : '';
      state.totalCredit = hasData ? formatMoney(totalCredit) : '';
      state.endingBalance = hasData ? formatMoney(runningBal) : '';

      return hasData
        ? { type: 'info', text: 'Totals — Debit: ₱' + formatMoney(totalDebit) + ' | Credit: ₱' + formatMoney(totalCredit) + ' | Ending Balance: ₱' + formatMoney(runningBal) }
        : null;
    },
    render(state, autoCalc) {
      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td>' + renderTextInput('items.' + idx + '.date', row.date, { className: 'center' }) + '</td>' +
            '<td>' + renderTextarea('items.' + idx + '.particulars', row.particulars) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.ref', row.ref, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.debit', row.debit, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.credit', row.credit, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.balance', row.balance, { className: 'right' }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form">' +
        '<div class="coa-appendix-tag">Appendix 5</div>' +
        '<div class="coa-title">GENERAL LEDGER</div>' +
        '<div class="unboxed-meta">' +
        '<div class="meta-left">' +
        '<div class="field-row"><span class="field-label"><strong>Entity Name:</strong></span>' + renderTextInput('entityName', state.entityName, { className: 'line-input bold' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Account Title:</strong></span>' + renderTextInput('accountTitle', state.accountTitle, { className: 'line-input' }) + '</div>' +
        '</div>' +
        '<div class="meta-right">' +
        '<div class="field-row"><span class="field-label"><strong>Fund Cluster :</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>UACS Object Code:</strong></span>' + renderTextInput('uacsCode', state.uacsCode, { className: 'line-input' }) + '</div>' +
        '</div>' +
        '</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:12%" />' +
        '<col style="width:36%" />' +
        '<col style="width:11%" />' +
        '<col style="width:13%" />' +
        '<col style="width:14%" />' +
        '<col style="width:14%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<thead>' +
        '<tr>' +
        '<th rowspan="2">Date</th>' +
        '<th rowspan="2">Particulars</th>' +
        '<th rowspan="2">Ref.</th>' +
        '<th colspan="3">Amount</th>' +
        '<th rowspan="2" class="row-action-col no-print"></th>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<th>Debit</th>' +
        '<th>Credit</th>' +
        '<th>Balance</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '<tfoot>' +
        '<tr class="section-heavy-top">' +
        '<td></td>' +
        '<td class="center"><strong>Totals</strong></td>' +
        '<td></td>' +
        '<td>' + renderTextInput('totalDebit', state.totalDebit, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td>' + renderTextInput('totalCredit', state.totalCredit, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td>' + renderTextInput('endingBalance', state.endingBalance, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tfoot>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix36 = {
    id: 'appendix36',
    appendix: 'Appendix 36',
    title: 'Journal Entry Voucher',
    category: 'Vouchers',
    defaultPaper: 'A4',
    defaultOrientation: 'portrait',
    rowFactory: () => ({
      rc: '',
      accountsExplanation: '',
      uacsCode: '',
      debit: '',
      credit: '',
    }),
    createInitialState(defaults) {
      return {
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        jevNo: '',
        date: '',
        items: makeRows(18, appendix36.rowFactory),
        totalDebit: '',
        totalCredit: '',
        preparedBy: '',
        certifiedBy: '',
      };
    },
    recalculate(state) {
      let totalDr = 0;
      let totalCr = 0;
      let hasData = false;
      state.items.forEach((row) => {
        const dr = parseNum(row.debit);
        const cr = parseNum(row.credit);
        if (dr !== null) {
          totalDr += dr;
          hasData = true;
        }
        if (cr !== null) {
          totalCr += cr;
          hasData = true;
        }
      });

      state.totalDebit = hasData ? formatMoney(totalDr) : '';
      state.totalCredit = hasData ? formatMoney(totalCr) : '';

      if (!hasData) return null;
      const diff = Math.abs(totalDr - totalCr);
      if (diff < 0.005) {
        return { type: 'ok', text: 'JEV Balanced: Total Debit = Total Credit = ₱' + formatMoney(totalDr) };
      }
      return {
        type: 'warn',
        text: 'Out of Balance by ₱' + formatMoney(diff) + ' (Debit: ₱' + formatMoney(totalDr) + ' vs Credit: ₱' + formatMoney(totalCr) + ')',
      };
    },
    render(state, autoCalc) {
      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td>' + renderTextInput('items.' + idx + '.rc', row.rc, { className: 'center' }) + '</td>' +
            '<td>' + renderTextarea('items.' + idx + '.accountsExplanation', row.accountsExplanation) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.uacsCode', row.uacsCode, { className: 'center' }) + '</td>' +
            '<td class="center" style="border-right:1px solid #000;">' + (idx === 0 ? 'P' : '') + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.debit', row.debit, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.credit', row.credit, { className: 'right' }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form">' +
        '<div class="coa-appendix-tag">Appendix 36</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:17%" />' +
        '<col style="width:32%" />' +
        '<col style="width:16%" />' +
        '<col style="width:3%" />' +
        '<col style="width:16%" />' +
        '<col style="width:16%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<tbody>' +
        '<tr>' +
        '<td colspan="4" rowspan="2" class="cell-pad top">' +
        '<div class="coa-title" style="margin:2px 0 8px;">JOURNAL ENTRY VOUCHER</div>' +
        '<div class="field-row"><span class="field-label"><strong>Entity Name :</strong></span>' + renderTextInput('entityName', state.entityName, { className: 'line-input bold' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Fund Cluster :</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td colspan="2" class="cell-pad">' +
        '<div class="field-row"><span class="field-label"><strong>JEV No.:</strong></span>' + renderTextInput('jevNo', state.jevNo, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<td colspan="2" class="cell-pad">' +
        '<div class="field-row"><span class="field-label"><strong>Date :</strong></span>' + renderTextInput('date', state.date, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '<thead>' +
        '<tr class="section-heavy-top">' +
        '<th rowspan="3">Responsibility<br/>Center</th>' +
        '<th colspan="5">ACCOUNTING ENTRIES</th>' +
        '<th rowspan="3" class="row-action-col no-print"></th>' +
        '</tr>' +
        '<tr>' +
        '<th rowspan="2">Accounts and Explanation</th>' +
        '<th rowspan="2">UACS Object<br/>Code</th>' +
        '<th colspan="3">Amount</th>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<th colspan="2">Debit</th>' +
        '<th>Credit</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' +
        rowsHtml +
        '<tr class="section-heavy-top section-heavy-bottom">' +
        '<td colspan="2"></td>' +
        '<td class="center"><strong>TOTAL</strong></td>' +
        '<td></td>' +
        '<td>' + renderTextInput('totalDebit', state.totalDebit, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td>' + renderTextInput('totalCredit', state.totalCredit, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td colspan="2" class="cell-pad top">' +
        '<div>Prepared by:</div>' +
        '<div class="sig-block">' +
        '<div class="sig-line-wrap">' + renderTextInput('preparedBy', state.preparedBy, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Accounting Personnel</div>' +
        '</div>' +
        '</td>' +
        '<td colspan="4" class="cell-pad top">' +
        '<div>Certified Correct:</div>' +
        '<div class="sig-block">' +
        '<div class="sig-line-wrap">' + renderTextInput('certifiedBy', state.certifiedBy, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Head, Accounting Division/Unit</div>' +
        '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix32 = {
    id: 'appendix32',
    appendix: 'Appendix 32',
    title: 'Disbursement Voucher',
    category: 'Vouchers',
    defaultPaper: 'A4',
    defaultOrientation: 'portrait',
    rowFactory: () => ({
      particulars: '',
      rc: '',
      mfoPap: '',
      amount: '',
    }),
    accountingRowFactory: () => ({
      accountTitle: '',
      uacsCode: '',
      debit: '',
      credit: '',
    }),
    createInitialState(defaults) {
      return {
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        date: '',
        dvNo: '',
        linkedPrNo: '',
        linkedPoNo: '',
        modeMds: false,
        modeCommercial: false,
        modeAda: false,
        modeOthers: false,
        modeOthersText: '',
        payee: '',
        tinEmployeeNo: '',
        orsBursNo: '',
        address: '',
        items: makeRows(7, appendix32.rowFactory),
        amountDue: '',
        supervisorInfo: '',
        accountingRows: makeRows(3, appendix32.accountingRowFactory),
        acctTotalDebit: '',
        acctTotalCredit: '',
        certCashAvailable: false,
        certAda: false,
        certDocsComplete: false,
        cPrintedName: '',
        cPosition: 'Head, Accounting Unit/Authorized Representative',
        cDate: '',
        dPrintedName: '',
        dPosition: 'Agency Head/Authorized Representative',
        dDate: '',
        checkAdaNo: '',
        eCheckDate: '',
        bankNameAccount: '',
        eSigDate: '',
        ePrintedName: '',
        jevNo: '',
        jevDate: '',
        officialReceiptInfo: '',
      };
    },
    recalculate(state) {
      let amountDue = 0;
      let hasAmt = false;
      state.items.forEach((row) => {
        const amt = parseNum(row.amount);
        if (amt !== null) {
          amountDue += amt;
          hasAmt = true;
        }
      });
      state.amountDue = hasAmt ? formatMoney(amountDue) : '';

      let drTotal = 0;
      let crTotal = 0;
      let hasAcct = false;
      state.accountingRows.forEach((row) => {
        const dr = parseNum(row.debit);
        const cr = parseNum(row.credit);
        if (dr !== null) {
          drTotal += dr;
          hasAcct = true;
        }
        if (cr !== null) {
          crTotal += cr;
          hasAcct = true;
        }
      });
      state.acctTotalDebit = hasAcct ? formatMoney(drTotal) : '';
      state.acctTotalCredit = hasAcct ? formatMoney(crTotal) : '';

      if (hasAcct) {
        const diff = Math.abs(drTotal - crTotal);
        if (diff < 0.005) {
          return {
            type: 'ok',
            text: (hasAmt ? 'Amount Due: ₱' + formatMoney(amountDue) + ' | ' : '') + 'Box B Accounting Entry Balanced (₱' + formatMoney(drTotal) + ')',
          };
        }
        return {
          type: 'warn',
          text: (hasAmt ? 'Amount Due: ₱' + formatMoney(amountDue) + ' | ' : '') + 'Box B Accounting Entry Out of Balance by ₱' + formatMoney(diff),
        };
      }
      return hasAmt ? { type: 'info', text: 'Amount Due: ₱' + formatMoney(amountDue) } : null;
    },
    render(state, autoCalc) {
      const itemsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td colspan="3">' + renderTextarea('items.' + idx + '.particulars', row.particulars) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.rc', row.rc, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.mfoPap', row.mfoPap, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.amount', row.amount, { className: 'right' }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      const acctRowsHtml = state.accountingRows
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td colspan="3">' + renderTextInput('accountingRows.' + idx + '.accountTitle', row.accountTitle) + '</td>' +
            '<td>' + renderTextInput('accountingRows.' + idx + '.uacsCode', row.uacsCode, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('accountingRows.' + idx + '.debit', row.debit, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('accountingRows.' + idx + '.credit', row.credit, { className: 'right' }) + '</td>' +
            renderRowDelete('accountingRows', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form compact-form">' +
        '<div class="coa-appendix-tag">Appendix 32</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:12%" />' +
        '<col style="width:22%" />' +
        '<col style="width:18%" />' +
        '<col style="width:16%" />' +
        '<col style="width:14%" />' +
        '<col style="width:18%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<tbody>' +
        '<tr>' +
        '<td colspan="5" rowspan="2" class="cell-pad" style="text-align:center;">' +
        '<div class="coa-subtitle-center">' + renderTextInput('entityName', state.entityName, { className: 'center bold', placeholder: 'Entity Name' }) + '</div>' +
        '<div class="coa-title" style="margin:2px 0;">DISBURSEMENT VOUCHER</div>' +
        '</td>' +
        '<td class="cell-pad"><div class="field-row"><span class="field-label"><strong>Fund Cluster :</strong></span>' + renderTextInput('fundCluster', state.fundCluster) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<td class="cell-pad">' +
        '<div class="field-row"><span class="field-label"><strong>Date :</strong></span>' + renderTextInput('date', state.date) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>DV No. :</strong></span>' + renderTextInput('dvNo', state.dvNo) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>PR Ref. :</strong></span>' + renderTextInput('linkedPrNo', state.linkedPrNo, { placeholder: 'linked PR No.' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>PO Ref. :</strong></span>' + renderTextInput('linkedPoNo', state.linkedPoNo, { placeholder: 'linked PO No.' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top">' +
        '<td class="cell-pad"><strong>Mode of<br/>Payment</strong></td>' +
        '<td colspan="5" class="cell-pad">' +
        '<div class="check-group">' +
        renderCheckbox('modeMds', state.modeMds, 'MDS Check') +
        renderCheckbox('modeCommercial', state.modeCommercial, 'Commercial Check') +
        renderCheckbox('modeAda', state.modeAda, 'ADA') +
        '<span style="display:inline-flex;align-items:center;gap:5px;">' +
        renderCheckbox('modeOthers', state.modeOthers, 'Others (Please specify)') +
        '<span style="width:120px;">' + renderTextInput('modeOthersText', state.modeOthersText, { className: 'line-input' }) + '</span>' +
        '</span>' +
        '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<td class="cell-pad"><strong>Payee</strong></td>' +
        '<td colspan="2" class="cell-pad">' + renderTextInput('payee', state.payee, { className: 'bold' }) + '</td>' +
        '<td colspan="2" class="cell-pad top"><div><strong>TIN/Employee No.:</strong></div>' + renderTextInput('tinEmployeeNo', state.tinEmployeeNo) + '</td>' +
        '<td class="cell-pad top"><div><strong>ORS/BURS No.:</strong></div>' + renderTextInput('orsBursNo', state.orsBursNo) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<td class="cell-pad"><strong>Address</strong></td>' +
        '<td colspan="5" class="cell-pad">' + renderTextInput('address', state.address) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<th colspan="3">Particulars</th>' +
        '<th>Responsibility<br/>Center</th>' +
        '<th>MFO/PAP</th>' +
        '<th>Amount</th>' +
        '<th class="row-action-col no-print"></th>' +
        '</tr>' +
        itemsHtml +
        '<tr class="section-heavy-top section-heavy-bottom">' +
        '<td colspan="3" class="center"><strong>Amount Due</strong></td>' +
        '<td></td><td></td>' +
        '<td>' + renderTextInput('amountDue', state.amountDue, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td colspan="6" class="cell-pad">' +
        '<div><strong>A.</strong> Certified: Expenses/Cash Advance necessary, lawful and incurred under my direct supervision.</div>' +
        '<div class="sig-block" style="padding-bottom:2px;">' +
        '<div class="sig-line-wrap" style="width:65%;margin-top:18px;">' + renderTextInput('supervisorInfo', state.supervisorInfo, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Printed Name, Designation and Signature of Supervisor</div>' +
        '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="section-heavy-top">' +
        '<td colspan="6" class="cell-pad">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<span><strong>B.</strong> Accounting Entry:</span>' +
        '<span class="no-print" style="display:inline-flex;gap:6px;">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-add-table="accountingRows">+ Accounting Row</button>' +
        '</span>' +
        '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr>' +
        '<th colspan="3">Account Title</th>' +
        '<th>UACS Code</th>' +
        '<th>Debit</th>' +
        '<th>Credit</th>' +
        '<th class="row-action-col no-print"></th>' +
        '</tr>' +
        acctRowsHtml +
        '<tr class="section-heavy-bottom">' +
        '<td colspan="4" class="right"><strong>Totals (Box B)</strong></td>' +
        '<td>' + renderTextInput('acctTotalDebit', state.acctTotalDebit, { className: 'right bold computed-field', readonly: true }) + '</td>' +
        '<td>' + renderTextInput('acctTotalCredit', state.acctTotalCredit, { className: 'right bold computed-field', readonly: true }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td colspan="3" class="cell-pad top">' +
        '<div><strong>C. Certified:</strong></div>' +
        '<div style="display:flex;flex-direction:column;gap:4px;margin-top:4px;">' +
        renderCheckbox('certCashAvailable', state.certCashAvailable, 'Cash available') +
        renderCheckbox('certAda', state.certAda, 'Subject to Authority to Debit Account (when applicable)') +
        renderCheckbox('certDocsComplete', state.certDocsComplete, 'Supporting documents complete and amount claimed proper') +
        '</div>' +
        '</td>' +
        '<td colspan="3" class="cell-pad top">' +
        '<div><strong>D. Approved for Payment</strong></div>' +
        '<div style="height:46px;"></div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="center">Signature</td>' +
        '<td colspan="2" style="height:26px;"></td>' +
        '<td class="center">Signature</td>' +
        '<td colspan="2" style="height:26px;"></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="center">Printed<br/>Name</td>' +
        '<td colspan="2">' + renderTextInput('cPrintedName', state.cPrintedName, { className: 'center bold' }) + '</td>' +
        '<td class="center">Printed<br/>Name</td>' +
        '<td colspan="2">' + renderTextInput('dPrintedName', state.dPrintedName, { className: 'center bold' }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="center">Position</td>' +
        '<td colspan="2">' + renderTextInput('cPosition', state.cPosition, { className: 'center' }) + '</td>' +
        '<td class="center">Position</td>' +
        '<td colspan="2">' + renderTextInput('dPosition', state.dPosition, { className: 'center' }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break section-heavy-bottom">' +
        '<td class="center">Date</td>' +
        '<td colspan="2">' + renderTextInput('cDate', state.cDate, { className: 'center' }) + '</td>' +
        '<td class="center">Date</td>' +
        '<td colspan="2">' + renderTextInput('dDate', state.dDate, { className: 'center' }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td colspan="5" class="cell-pad"><strong>E. Receipt of Payment</strong></td>' +
        '<td class="cell-pad"><div class="field-row"><span class="field-label"><strong>JEV No.</strong></span>' + renderTextInput('jevNo', state.jevNo) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="cell-pad">Check/<br/>ADA No. :</td>' +
        '<td>' + renderTextInput('checkAdaNo', state.checkAdaNo) + '</td>' +
        '<td><div class="field-row"><span class="field-label">Date :</span>' + renderTextInput('eCheckDate', state.eCheckDate) + '</div></td>' +
        '<td colspan="2" class="top"><div style="font-size:8.5pt;">Bank Name &amp; Account Number:</div>' + renderTextInput('bankNameAccount', state.bankNameAccount) + '</td>' +
        '<td rowspan="2" class="top"><div class="field-row"><span class="field-label">Date</span>' + renderTextInput('jevDate', state.jevDate) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td class="cell-pad">Signature :</td>' +
        '<td></td>' +
        '<td><div class="field-row"><span class="field-label">Date :</span>' + renderTextInput('eSigDate', state.eSigDate) + '</div></td>' +
        '<td colspan="2"><div class="field-row"><span class="field-label">Printed Name:</span>' + renderTextInput('ePrintedName', state.ePrintedName) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td colspan="6" class="cell-pad"><div class="field-row"><span class="field-label">Official Receipt No. &amp; Date/Other Documents</span>' + renderTextInput('officialReceiptInfo', state.officialReceiptInfo) + '</div></td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix6 = {
    id: 'appendix6',
    appendix: 'Appendix 6',
    title: 'Subsidiary Ledger',
    category: 'Accounting Ledgers',
    defaultPaper: 'A4',
    defaultOrientation: 'portrait',
    rowFactory: () => ({
      date: '',
      particulars: '',
      ref: '',
      debit: '',
      credit: '',
      balance: '',
    }),
    createInitialState(defaults) {
      return {
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        accountOf: '',
        officeAddress: '',
        contactPerson: '',
        contactInfo: '',
        glCode: '',
        slCode: '',
        items: makeRows(20, appendix6.rowFactory),
        totalDebit: '',
        totalCredit: '',
        endingBalance: '',
      };
    },
    recalculate(state) {
      let runningBal = 0;
      let totalDebit = 0;
      let totalCredit = 0;
      let hasData = false;

      state.items.forEach((row, idx) => {
        const dr = parseNum(row.debit);
        const cr = parseNum(row.credit);
        if (dr !== null || cr !== null) {
          hasData = true;
          totalDebit += dr || 0;
          totalCredit += cr || 0;
          runningBal = runningBal + (dr || 0) - (cr || 0);
          row.balance = formatMoney(runningBal);
        } else if (idx === 0 && parseNum(row.balance) !== null) {
          hasData = true;
          runningBal = parseNum(row.balance) || 0;
        } else if (hasData && !row.date && !row.particulars && !row.ref) {
          row.balance = '';
        }
      });

      state.totalDebit = hasData ? formatMoney(totalDebit) : '';
      state.totalCredit = hasData ? formatMoney(totalCredit) : '';
      state.endingBalance = hasData ? formatMoney(runningBal) : '';

      return hasData
        ? { type: 'info', text: 'Totals — Debit: ₱' + formatMoney(totalDebit) + ' | Credit: ₱' + formatMoney(totalCredit) + ' | Ending Balance: ₱' + formatMoney(runningBal) }
        : null;
    },
    render(state, autoCalc) {
      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td>' + renderTextInput('items.' + idx + '.date', row.date, { className: 'center' }) + '</td>' +
            '<td>' + renderTextarea('items.' + idx + '.particulars', row.particulars) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.ref', row.ref, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.debit', row.debit, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.credit', row.credit, { className: 'right' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.balance', row.balance, { className: 'right' }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form">' +
        '<div class="coa-appendix-tag">Appendix 6</div>' +
        '<div class="coa-title">SUBSIDIARY LEDGER</div>' +
        '<div class="unboxed-meta">' +
        '<div class="meta-left"><div class="field-row"><span class="field-label"><strong>Entity Name :</strong></span>' + renderTextInput('entityName', state.entityName, { className: 'line-input bold' }) + '</div></div>' +
        '<div class="meta-right"><div class="field-row"><span class="field-label"><strong>Fund Cluster :</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input' }) + '</div></div>' +
        '</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:12%" />' +
        '<col style="width:36%" />' +
        '<col style="width:11%" />' +
        '<col style="width:13%" />' +
        '<col style="width:14%" />' +
        '<col style="width:14%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<tbody>' +
        '<tr class="section-heavy-bottom">' +
        '<td colspan="3" class="cell-pad top">' +
        '<div class="field-row"><span class="field-label">Account of:</span>' + renderTextInput('accountOf', state.accountOf, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Office/Address:</span>' + renderTextInput('officeAddress', state.officeAddress, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Contact Person:</span>' + renderTextInput('contactPerson', state.contactPerson, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label">Contact Number/Email Address:</span>' + renderTextInput('contactInfo', state.contactInfo, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td colspan="3" class="cell-pad top">' +
        '<div style="text-align:center;font-weight:700;margin-bottom:4px;">Account Code</div>' +
        '<div class="field-row"><span class="field-label"><strong>GL</strong></span>' + renderTextInput('glCode', state.glCode, { className: 'line-input' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>SL</strong></span>' + renderTextInput('slCode', state.slCode, { className: 'line-input' }) + '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '<thead>' +
        '<tr>' +
        '<th rowspan="2">Date</th>' +
        '<th rowspan="2">Particulars</th>' +
        '<th rowspan="2">Ref.</th>' +
        '<th colspan="3">Amount</th>' +
        '<th rowspan="2" class="row-action-col no-print"></th>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<th>Debit</th>' +
        '<th>Credit</th>' +
        '<th>Balance</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '<tfoot>' +
        '<tr class="section-heavy-top">' +
        '<td></td>' +
        '<td class="center"><strong>Totals</strong></td>' +
        '<td></td>' +
        '<td>' + renderTextInput('totalDebit', state.totalDebit, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td>' + renderTextInput('totalCredit', state.totalCredit, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td>' + renderTextInput('endingBalance', state.endingBalance, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tfoot>' +
        '</table>' +
        '</div>'
      );
    },
  };

  const appendix35 = {
    id: 'appendix35',
    appendix: 'Appendix 35',
    title: 'Report of Checks Issued',
    category: 'Cash & Treasury',
    defaultPaper: 'A4',
    defaultOrientation: 'landscape',
    rowFactory: () => ({
      checkDate: '',
      serialNo: '',
      dvPayrollNo: '',
      orsBursNo: '',
      payee: '',
      uacsCode: '',
      natureOfPayment: '',
      amount: '',
    }),
    createInitialState(defaults) {
      return {
        periodCovered: '',
        entityName: (defaults && defaults.entityName) || '',
        fundCluster: (defaults && defaults.fundCluster) || '',
        bankAccountNo: '',
        reportNo: '',
        sheetNo: '1',
        items: makeRows(10, appendix35.rowFactory),
        grandTotal: '',
        certifierName: '',
        certifierPosition: 'Cashier III / Disbursing Officer',
      };
    },
    recalculate(state) {
      let total = 0;
      let count = 0;
      state.items.forEach((row) => {
        const amt = parseNum(row.amount);
        if (amt !== null) {
          total += amt;
          count++;
        }
      });
      state.grandTotal = count > 0 ? formatMoney(total) : '';
      return count > 0
        ? {
            type: 'ok',
            text:
              'Report of Checks Issued Grand Total: ₱' +
              formatMoney(total) +
              ' (' +
              count +
              ' check' +
              (count === 1 ? '' : 's') +
              ')',
          }
        : null;
    },
    render(state, autoCalc) {
      const serials = state.items
        .map((r) => String((r && r.serialNo) || '').trim())
        .filter(Boolean);
      const firstSerial = serials.length ? serials[0] : '______';
      const lastSerial = serials.length ? serials[serials.length - 1] : '______';

      const rowsHtml = state.items
        .map((row, idx) => {
          return (
            '<tr>' +
            '<td>' + renderTextInput('items.' + idx + '.checkDate', row.checkDate, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.serialNo', row.serialNo, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.dvPayrollNo', row.dvPayrollNo, { className: 'center' }) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.orsBursNo', row.orsBursNo, { className: 'center' }) + '</td>' +
            '<td>' + renderTextarea('items.' + idx + '.payee', row.payee) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.uacsCode', row.uacsCode, { className: 'center' }) + '</td>' +
            '<td>' + renderTextarea('items.' + idx + '.natureOfPayment', row.natureOfPayment) + '</td>' +
            '<td>' + renderTextInput('items.' + idx + '.amount', row.amount, { className: 'right' }) + '</td>' +
            renderRowDelete('items', idx) +
            '</tr>'
          );
        })
        .join('');

      return (
        '<div class="coa-form compact-form appendix35-form">' +
        '<div class="coa-appendix-tag">Appendix 35</div>' +
        '<div class="coa-title">REPORT OF CHECKS ISSUED</div>' +
        '<div class="coa-subtitle-center" style="display:flex;justify-content:center;align-items:baseline;gap:6px;">' +
        '<span>Period Covered:</span>' +
        '<span style="width:200px;display:inline-block;">' +
        renderTextInput('periodCovered', state.periodCovered, { className: 'line-input center bold', placeholder: 'e.g. June 1-30, 2026' }) +
        '</span>' +
        '</div>' +
        '<div class="unboxed-meta">' +
        '<div class="meta-left">' +
        '<div class="field-row"><span class="field-label"><strong>Entity Name :</strong></span>' + renderTextInput('entityName', state.entityName, { className: 'line-input bold' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Fund Cluster :</strong></span>' + renderTextInput('fundCluster', state.fundCluster, { className: 'line-input bold' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Bank Name/Account No. :</strong></span>' + renderTextInput('bankAccountNo', state.bankAccountNo, { className: 'line-input bold' }) + '</div>' +
        '</div>' +
        '<div class="meta-right">' +
        '<div class="field-row"><span class="field-label"><strong>Report No.:</strong></span>' + renderTextInput('reportNo', state.reportNo, { className: 'line-input bold' }) + '</div>' +
        '<div class="field-row"><span class="field-label"><strong>Sheet No.:</strong></span>' + renderTextInput('sheetNo', state.sheetNo, { className: 'line-input bold' }) + '</div>' +
        '</div>' +
        '</div>' +
        '<div class="subtable-toolbar no-print">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-add-table="items">+ Add Check Row</button>' +
        '</div>' +
        '<table class="coa-table thick-outer">' +
        '<colgroup>' +
        '<col style="width:8%" />' +
        '<col style="width:7%" />' +
        '<col style="width:10%" />' +
        '<col style="width:11%" />' +
        '<col style="width:17%" />' +
        '<col style="width:10%" />' +
        '<col style="width:26%" />' +
        '<col style="width:11%" />' +
        '<col class="row-action-col no-print" />' +
        '</colgroup>' +
        '<thead>' +
        '<tr class="section-heavy-top">' +
        '<th colspan="2">Check</th>' +
        '<th rowspan="2">DV/Payroll No.</th>' +
        '<th rowspan="2">ORS/BURS No.</th>' +
        '<th rowspan="2">Payee</th>' +
        '<th rowspan="2">UACS Object Code</th>' +
        '<th rowspan="2">Nature of Payment</th>' +
        '<th rowspan="2">Amount</th>' +
        '<th rowspan="2" class="row-action-col no-print"></th>' +
        '</tr>' +
        '<tr class="section-heavy-bottom">' +
        '<th>Date</th>' +
        '<th>Serial No.</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' +
        rowsHtml +
        '<tr class="section-heavy-top section-heavy-bottom">' +
        '<td colspan="7" class="right cell-pad"><strong>Grand Total</strong></td>' +
        '<td>' + renderTextInput('grandTotal', state.grandTotal, { className: 'right bold' + (autoCalc ? ' computed-field' : ''), readonly: autoCalc }) + '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '<tr class="avoid-break">' +
        '<td colspan="8" class="cell-pad" style="padding:10px 16px 8px;">' +
        '<div style="text-align:center;font-weight:700;margin-bottom:4px;">CERTIFICATION</div>' +
        '<div style="text-align:center;margin-bottom:14px;">' +
        'I hereby certify on my official oath that this Report of Checks Issued in ' +
        '<span>' + esc(state.sheetNo || '1') + '</span> sheet(s) is a full, true and correct statement of all checks issued by me during the period stated above for which Check Nos. ' +
        '<strong>' + esc(firstSerial) + '</strong> to <strong>' + esc(lastSerial) + '</strong> inclusive, were actually issued by me in payment for obligations shown in the attached disbursement vouchers/payrolls.' +
        '</div>' +
        '<div class="sig-block" style="max-width:340px;margin:0 auto;">' +
        '<div class="sig-line-wrap">' + renderTextInput('certifierName', state.certifierName, { className: 'center bold' }) + '</div>' +
        '<div class="sig-caption">Name and Signature of Disbursing Officer / Cashier</div>' +
        '<div class="sig-subline-wrap">' + renderTextInput('certifierPosition', state.certifierPosition, { className: 'center' }) + '</div>' +
        '<div class="sig-caption">Official Designation</div>' +
        '</div>' +
        '</td>' +
        '<td class="row-action-col no-print"></td>' +
        '</tr>' +
        '</tbody>' +
        '</table>' +
        '</div>'
      );
    },
  };

  global.GAM_FORMS = [
    appendix61,
    appendix60,
    appendix32,
    appendix44,
    appendix5,
    appendix6,
    appendix57,
    appendix58,
  ];
})(window);


