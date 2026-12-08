/**
 * WM Center Expansion — Google Apps Script Backend
 * Tempelkan kode ini pada Apps Script (Extensions -> Apps Script) di Google Spreadsheet Anda,
 * lalu deploy sebagai Web App (Execute as: Me, Who has access: Anyone).
 */

var SHEET_SCHEMAS = {
  users: ['email', 'name', 'role', 'active'],
  categories: ['id', 'name', 'createdAt'],
  projects: ['id', 'name', 'comparisonSheetUrl', 'createdAt', 'createdBy', 'archivedAt', 'archivedBy'],
  vendors: ['id', 'name', 'categoryId', 'pic', 'description', 'chatContact', 'createdAt', 'createdBy'],
  quotes: [
    'id',
    'projectId',
    'vendorId',
    'categoryId',
    'amount',
    'status',
    'notes',
    'originalQuoteUrl',
    'approvedAt',
    'approvedBy',
    'archivedAt',
    'archivedBy',
    'createdAt',
    'createdBy',
  ],
};

var DRIVE_UPLOAD_FOLDER_ID = '1_CmSC_P-2FJEynHw_XeS7YvUZxBnKXsN';
var MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

function setupSpreadsheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'Spreadsheet aktif tidak ditemukan. Pastikan Apps Script dibuka dari dalam Google Spreadsheet melalui menu Extensions -> Apps Script.'
    );
  }
  ensureSheets_(ss);
  DriveApp.getFolderById(DRIVE_UPLOAD_FOLDER_ID).getName();
  SpreadsheetApp.flush();
  return { ok: true, spreadsheetName: ss.getName() };
}

function doGet() {
  var result = setupSpreadsheet();
  return jsonOut({
    ok: true,
    service: 'WM Center Vendor Tracking API',
    spreadsheet: result.spreadsheetName,
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(body.action || '').trim();
    var payload = body.payload || {};
    var actorEmail = String(body.actorEmail || '').trim().toLowerCase();
    var actorName = String(body.actorName || '').trim();

    if (!actorEmail) {
      return jsonOut({ ok: false, code: 'UNAUTHORIZED', message: 'Email akun Google tidak ditemukan.' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSheets_(ss);

    var userRecord = findAuthorizedUser_(ss, actorEmail);
    if (!userRecord) {
      return jsonOut({
        ok: false,
        code: 'USER_NOT_REGISTERED',
        message: 'Email ' + actorEmail + ' belum terdaftar atau belum diaktifkan pada sheet users.',
      });
    }

    var effectiveUser = {
      email: userRecord.email,
      name: userRecord.name || actorName || actorEmail.split('@')[0],
      role: userRecord.role,
    };

    if (action === 'verifyAndBootstrap') {
      return jsonOut({
        ok: true,
        data: buildBootstrap_(ss, effectiveUser),
      });
    }

    if (action === 'addCategory') {
      var catName = String(payload.name || '').trim();
      if (!catName) {
        return jsonOut({ ok: false, code: 'VALIDATION_ERROR', message: 'Nama kategori wajib diisi.' });
      }
      var categories = readSheetObjects_(ss.getSheetByName('categories'));
      var existingCat = categories.filter(function (c) {
        return String(c.name || '').trim().toLowerCase() === catName.toLowerCase();
      })[0];
      if (existingCat) {
        return jsonOut({ ok: true, data: { category: existingCat, bootstrap: buildBootstrap_(ss, effectiveUser) } });
      }
      var newCat = {
        id: generateId_('cat'),
        name: catName,
        createdAt: new Date().toISOString(),
      };
      appendObject_(ss.getSheetByName('categories'), SHEET_SCHEMAS.categories, newCat);
      return jsonOut({ ok: true, data: { category: newCat, bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'deleteCategory') {
      var categoryId = String(payload.id || '').trim();
      var vendors = readSheetObjects_(ss.getSheetByName('vendors'));
      var inUse = vendors.some(function (v) {
        return String(v.categoryId) === categoryId;
      });
      if (inUse) {
        return jsonOut({
          ok: false,
          code: 'CATEGORY_IN_USE',
          message: 'Kategori tidak dapat dihapus karena masih digunakan oleh vendor.',
        });
      }
      deleteById_(ss.getSheetByName('categories'), categoryId);
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'addProject') {
      var projName = String(payload.name || '').trim();
      if (!projName) {
        return jsonOut({ ok: false, code: 'VALIDATION_ERROR', message: 'Nama proyek wajib diisi.' });
      }
      var newProject = {
        id: generateId_('prj'),
        name: projName,
        comparisonSheetUrl: resolveAttachmentUrl_(payload, 'comparisonSheetUrl'),
        createdAt: new Date().toISOString(),
        createdBy: effectiveUser.email,
        archivedAt: '',
        archivedBy: '',
      };
      appendObject_(ss.getSheetByName('projects'), SHEET_SCHEMAS.projects, newProject);
      return jsonOut({ ok: true, data: { project: newProject, bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'updateProject') {
      var projId = String(payload.id || '').trim();
      var updatedName = String(payload.name || '').trim();
      if (!projId || !updatedName) {
        return jsonOut({ ok: false, code: 'VALIDATION_ERROR', message: 'Data proyek tidak lengkap.' });
      }
      updateById_(ss.getSheetByName('projects'), SHEET_SCHEMAS.projects, projId, {
        name: updatedName,
        comparisonSheetUrl: resolveAttachmentUrl_(payload, 'comparisonSheetUrl'),
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'archiveProject' || action === 'unarchiveProject') {
      if (effectiveUser.role !== 'requester') {
        return jsonOut({
          ok: false,
          code: 'FORBIDDEN',
          message: 'Hanya pengguna dengan peran Requester yang dapat mengarsipkan atau mengembalikan proyek.',
        });
      }

      var projectIdToArchive = String(payload.projectId || '').trim();
      var projectSheet = ss.getSheetByName('projects');
      var projectToArchive = readSheetObjects_(projectSheet).filter(function (project) {
        return String(project.id) === projectIdToArchive;
      })[0];
      if (!projectIdToArchive || !projectToArchive) {
        return jsonOut({ ok: false, code: 'PROJECT_NOT_FOUND', message: 'Proyek tidak ditemukan.' });
      }

      var isArchiveAction = action === 'archiveProject';
      updateById_(projectSheet, SHEET_SCHEMAS.projects, projectIdToArchive, {
        archivedAt: isArchiveAction ? new Date().toISOString() : '',
        archivedBy: isArchiveAction ? effectiveUser.email : '',
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'addVendor') {
      var vName = String(payload.name || '').trim();
      var vCatId = String(payload.categoryId || '').trim();
      var newCategoryName = String(payload.newCategoryName || '').trim();

      if (!vName) {
        return jsonOut({ ok: false, code: 'VALIDATION_ERROR', message: 'Nama vendor wajib diisi.' });
      }

      if (!vCatId && newCategoryName) {
        var existingCats = readSheetObjects_(ss.getSheetByName('categories'));
        var foundCat = existingCats.filter(function (c) {
          return String(c.name || '').trim().toLowerCase() === newCategoryName.toLowerCase();
        })[0];
        if (foundCat) {
          vCatId = foundCat.id;
        } else {
          var createdCat = {
            id: generateId_('cat'),
            name: newCategoryName,
            createdAt: new Date().toISOString(),
          };
          appendObject_(ss.getSheetByName('categories'), SHEET_SCHEMAS.categories, createdCat);
          vCatId = createdCat.id;
        }
      }

      if (!vCatId) {
        return jsonOut({ ok: false, code: 'VALIDATION_ERROR', message: 'Kategori vendor wajib dipilih.' });
      }

      var newVendor = {
        id: generateId_('vnd'),
        name: vName,
        categoryId: vCatId,
        pic: String(payload.pic || '').trim(),
        description: String(payload.description || '').trim(),
        chatContact: String(payload.chatContact || '').trim(),
        createdAt: new Date().toISOString(),
        createdBy: effectiveUser.email,
      };
      appendObject_(ss.getSheetByName('vendors'), SHEET_SCHEMAS.vendors, newVendor);
      return jsonOut({ ok: true, data: { vendor: newVendor, bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'updateVendor') {
      var editVendorId = String(payload.id || '').trim();
      var editVendorName = String(payload.name || '').trim();
      var editCategoryId = String(payload.categoryId || '').trim();
      var editNewCatName = String(payload.newCategoryName || '').trim();

      if (!editVendorId || !editVendorName) {
        return jsonOut({ ok: false, code: 'VALIDATION_ERROR', message: 'Nama vendor wajib diisi.' });
      }

      if (!editCategoryId && editNewCatName) {
        var catRows = readSheetObjects_(ss.getSheetByName('categories'));
        var matchedCat = catRows.filter(function (c) {
          return String(c.name || '').trim().toLowerCase() === editNewCatName.toLowerCase();
        })[0];
        if (matchedCat) {
          editCategoryId = matchedCat.id;
        } else {
          var extraCat = {
            id: generateId_('cat'),
            name: editNewCatName,
            createdAt: new Date().toISOString(),
          };
          appendObject_(ss.getSheetByName('categories'), SHEET_SCHEMAS.categories, extraCat);
          editCategoryId = extraCat.id;
        }
      }

      updateById_(ss.getSheetByName('vendors'), SHEET_SCHEMAS.vendors, editVendorId, {
        name: editVendorName,
        categoryId: editCategoryId,
        pic: String(payload.pic || '').trim(),
        description: String(payload.description || '').trim(),
        chatContact: String(payload.chatContact || '').trim(),
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'deleteVendor') {
      var delVendorId = String(payload.id || '').trim();
      deleteById_(ss.getSheetByName('vendors'), delVendorId);
      deleteQuotesWhere_(ss.getSheetByName('quotes'), function (q) {
        return String(q.vendorId) === delVendorId && !q.archivedAt;
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'addQuote') {
      var qVendorId = String(payload.vendorId || '').trim();
      var qProjectId = String(payload.projectId || '').trim();
      if (!qVendorId || !qProjectId) {
        return jsonOut({ ok: false, code: 'VALIDATION_ERROR', message: 'Vendor dan proyek wajib dipilih.' });
      }
      var allVendors = readSheetObjects_(ss.getSheetByName('vendors'));
      var vendorObj = allVendors.filter(function (v) {
        return String(v.id) === qVendorId;
      })[0];
      if (!vendorObj) {
        return jsonOut({ ok: false, code: 'NOT_FOUND', message: 'Data vendor tidak ditemukan.' });
      }
      var quoteAmount = payload.amount === null || payload.amount === '' || payload.amount === undefined ? '' : Number(payload.amount);
      var newQuote = {
        id: generateId_('quo'),
        projectId: qProjectId,
        vendorId: qVendorId,
        categoryId: String(payload.categoryId || vendorObj.categoryId),
        amount: isNaN(quoteAmount) ? '' : quoteAmount,
        status: String(payload.status || 'submitted'),
        notes: String(payload.notes || '').trim(),
        originalQuoteUrl: resolveAttachmentUrl_(payload, 'originalQuoteUrl'),
        approvedAt: '',
        approvedBy: '',
        archivedAt: '',
        archivedBy: '',
        createdAt: new Date().toISOString(),
        createdBy: effectiveUser.email,
      };
      appendObject_(ss.getSheetByName('quotes'), SHEET_SCHEMAS.quotes, newQuote);
      return jsonOut({ ok: true, data: { quote: newQuote, bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'updateQuote') {
      var uQuoteId = String(payload.id || '').trim();
      var uAmount = payload.amount === null || payload.amount === '' || payload.amount === undefined ? '' : Number(payload.amount);
      updateById_(ss.getSheetByName('quotes'), SHEET_SCHEMAS.quotes, uQuoteId, {
        amount: isNaN(uAmount) ? '' : uAmount,
        status: String(payload.status || 'submitted'),
        notes: String(payload.notes || '').trim(),
        originalQuoteUrl: resolveAttachmentUrl_(payload, 'originalQuoteUrl'),
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'deleteQuote') {
      var dQuoteId = String(payload.id || '').trim();
      deleteById_(ss.getSheetByName('quotes'), dQuoteId);
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'approveQuote') {
      if (effectiveUser.role !== 'approver') {
        return jsonOut({ ok: false, code: 'FORBIDDEN', message: 'Hanya pengguna dengan peran Approver yang dapat menyetujui penawaran.' });
      }
      var targetQuoteId = String(payload.quoteId || '').trim();
      var quotesSheet = ss.getSheetByName('quotes');
      var allQuotes = readSheetObjects_(quotesSheet);
      var target = allQuotes.filter(function (q) {
        return String(q.id) === targetQuoteId;
      })[0];
      if (!target) {
        return jsonOut({ ok: false, code: 'NOT_FOUND', message: 'Penawaran tidak ditemukan.' });
      }
      var nowIso = new Date().toISOString();
      allQuotes.forEach(function (q) {
        if (String(q.projectId) === String(target.projectId) && String(q.categoryId) === String(target.categoryId) && !q.archivedAt) {
          if (String(q.id) === targetQuoteId) {
            updateById_(quotesSheet, SHEET_SCHEMAS.quotes, q.id, {
              status: 'approved',
              approvedAt: nowIso,
              approvedBy: effectiveUser.email,
            });
          } else {
            updateById_(quotesSheet, SHEET_SCHEMAS.quotes, q.id, {
              status: 'rejected',
              approvedAt: '',
              approvedBy: '',
            });
          }
        }
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'cancelApproval') {
      if (effectiveUser.role !== 'approver') {
        return jsonOut({ ok: false, code: 'FORBIDDEN', message: 'Hanya pengguna dengan peran Approver yang dapat membatalkan persetujuan.' });
      }
      var cProjId = String(payload.projectId || '').trim();
      var cCatId = String(payload.categoryId || '').trim();
      var qSheet = ss.getSheetByName('quotes');
      var list = readSheetObjects_(qSheet);
      list.forEach(function (q) {
        if (String(q.projectId) === cProjId && String(q.categoryId) === cCatId && !q.archivedAt) {
          if (q.status === 'approved' || q.status === 'rejected') {
            updateById_(qSheet, SHEET_SCHEMAS.quotes, q.id, {
              status: 'submitted',
              approvedAt: '',
              approvedBy: '',
            });
          }
        }
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'archivePackage') {
      if (effectiveUser.role !== 'approver') {
        return jsonOut({ ok: false, code: 'FORBIDDEN', message: 'Hanya pengguna dengan peran Approver yang dapat mengarsipkan paket.' });
      }
      var aProjId = String(payload.projectId || '').trim();
      var aCatId = String(payload.categoryId || '').trim();
      var archSheet = ss.getSheetByName('quotes');
      var archList = readSheetObjects_(archSheet);
      var archTime = new Date().toISOString();
      archList.forEach(function (q) {
        if (String(q.projectId) === aProjId && String(q.categoryId) === aCatId && !q.archivedAt) {
          updateById_(archSheet, SHEET_SCHEMAS.quotes, q.id, {
            archivedAt: archTime,
            archivedBy: effectiveUser.email,
          });
        }
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    if (action === 'unarchivePackage') {
      if (effectiveUser.role !== 'approver') {
        return jsonOut({ ok: false, code: 'FORBIDDEN', message: 'Hanya pengguna dengan peran Approver yang dapat mengembalikan arsip.' });
      }
      var uProjId = String(payload.projectId || '').trim();
      var uCatId = String(payload.categoryId || '').trim();
      var unarchSheet = ss.getSheetByName('quotes');
      var unarchList = readSheetObjects_(unarchSheet);
      unarchList.forEach(function (q) {
        if (String(q.projectId) === uProjId && String(q.categoryId) === uCatId && q.archivedAt) {
          updateById_(unarchSheet, SHEET_SCHEMAS.quotes, q.id, {
            archivedAt: '',
            archivedBy: '',
          });
        }
      });
      return jsonOut({ ok: true, data: { bootstrap: buildBootstrap_(ss, effectiveUser) } });
    }

    return jsonOut({ ok: false, code: 'UNKNOWN_ACTION', message: 'Aksi tidak dikenali.' });
  } catch (err) {
    return jsonOut({ ok: false, code: 'SERVER_ERROR', message: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function ensureSheets_(ss) {
  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    var headers = SHEET_SCHEMAS[sheetName];
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    } else if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    } else if (sheetName === 'projects') {
      var existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (header) {
        return String(header).trim();
      });
      var missingHeaders = headers.filter(function (header) {
        return existingHeaders.indexOf(header) === -1;
      });
      if (missingHeaders.length > 0) {
        var firstNewColumn = sheet.getLastColumn() + 1;
        sheet.getRange(1, firstNewColumn, 1, missingHeaders.length).setValues([missingHeaders]);
        sheet.getRange(1, firstNewColumn, 1, missingHeaders.length).setFontWeight('bold');
      }
    }
  });

  var usersSheet = ss.getSheetByName('users');
  if (usersSheet && usersSheet.getLastRow() <= 1) {
    var ownerEmail = '';
    try {
      ownerEmail = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
    } catch (e) {
      ownerEmail = '';
    }
    if (ownerEmail) {
      usersSheet.appendRow([ownerEmail, ownerEmail.split('@')[0], 'approver', true]);
    }
  }
}

function findAuthorizedUser_(ss, email) {
  var rows = readSheetObjects_(ss.getSheetByName('users'));
  for (var i = 0; i < rows.length; i++) {
    var rowEmail = String(rows[i].email || '').trim().toLowerCase();
    var rawActive = String(rows[i].active === undefined || rows[i].active === '' ? 'true' : rows[i].active).trim().toLowerCase();
    var isActive = rawActive === 'true' || rawActive === '1' || rawActive === 'yes' || rawActive === 'aktif';
    if (rowEmail === email && isActive) {
      var roleVal = String(rows[i].role || 'requester').trim().toLowerCase();
      return {
        email: rowEmail,
        name: String(rows[i].name || '').trim(),
        role: roleVal === 'approver' ? 'approver' : 'requester',
      };
    }
  }
  return null;
}

function buildBootstrap_(ss, userProfile) {
  return {
    userProfile: userProfile,
    categories: readSheetObjects_(ss.getSheetByName('categories')).map(function (c) {
      return {
        id: String(c.id || ''),
        name: String(c.name || '').trim(),
        createdAt: String(c.createdAt || ''),
      };
    }),
    projects: readSheetObjects_(ss.getSheetByName('projects')).map(function (p) {
      return {
        id: String(p.id || ''),
        name: String(p.name || '').trim(),
        comparisonSheetUrl: String(p.comparisonSheetUrl || '').trim(),
        createdAt: String(p.createdAt || ''),
        createdBy: String(p.createdBy || ''),
        archivedAt: p.archivedAt ? String(p.archivedAt) : null,
        archivedBy: p.archivedBy ? String(p.archivedBy) : null,
      };
    }),
    vendors: readSheetObjects_(ss.getSheetByName('vendors')).map(function (v) {
      return {
        id: String(v.id || ''),
        name: String(v.name || '').trim(),
        categoryId: String(v.categoryId || ''),
        pic: String(v.pic || '').trim(),
        description: String(v.description || '').trim(),
        chatContact: String(v.chatContact || '').trim(),
        createdAt: String(v.createdAt || ''),
        createdBy: String(v.createdBy || ''),
      };
    }),
    quotes: readSheetObjects_(ss.getSheetByName('quotes')).map(function (q) {
      return {
        id: String(q.id || ''),
        projectId: String(q.projectId || ''),
        vendorId: String(q.vendorId || ''),
        categoryId: String(q.categoryId || ''),
        amount: q.amount === '' || q.amount === null || q.amount === undefined ? null : Number(q.amount),
        status: String(q.status || 'submitted'),
        notes: String(q.notes || ''),
        originalQuoteUrl: String(q.originalQuoteUrl || ''),
        approvedAt: q.approvedAt ? String(q.approvedAt) : null,
        approvedBy: q.approvedBy ? String(q.approvedBy) : null,
        archivedAt: q.archivedAt ? String(q.archivedAt) : null,
        archivedBy: q.archivedBy ? String(q.archivedBy) : null,
        createdAt: String(q.createdAt || ''),
        createdBy: String(q.createdBy || ''),
      };
    }),
  };
}

function readSheetObjects_(sheet) {
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  var headers = values[0].map(function (h) {
    return String(h).trim();
  });
  var items = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var isEmpty = row.every(function (cell) {
      return cell === '' || cell === null || cell === undefined;
    });
    if (isEmpty) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = row[c];
    }
    items.push(obj);
  }
  return items;
}

function appendObject_(sheet, headers, obj) {
  var row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
}

function updateById_(sheet, headers, id, patch) {
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return false;
  var headerRow = values[0].map(function (h) {
    return String(h).trim();
  });
  var idCol = headerRow.indexOf('id');
  if (idCol === -1) return false;

  for (var r = 1; r < values.length; r++) {
    if (String(values[r][idCol]) === String(id)) {
      Object.keys(patch).forEach(function (key) {
        var col = headerRow.indexOf(key);
        if (col !== -1) {
          sheet.getRange(r + 1, col + 1).setValue(patch[key] !== undefined && patch[key] !== null ? patch[key] : '');
        }
      });
      return true;
    }
  }
  return false;
}

function deleteById_(sheet, id) {
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return false;
  var idCol = values[0].map(function (h) {
    return String(h).trim();
  }).indexOf('id');
  if (idCol === -1) return false;

  for (var r = values.length - 1; r >= 1; r--) {
    if (String(values[r][idCol]) === String(id)) {
      sheet.deleteRow(r + 1);
      return true;
    }
  }
  return false;
}

function deleteQuotesWhere_(sheet, predicate) {
  var objects = readSheetObjects_(sheet);
  var toDeleteIds = {};
  objects.forEach(function (obj) {
    if (predicate(obj)) toDeleteIds[String(obj.id)] = true;
  });
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return;
  var idCol = values[0].map(function (h) {
    return String(h).trim();
  }).indexOf('id');
  for (var r = values.length - 1; r >= 1; r--) {
    if (toDeleteIds[String(values[r][idCol])]) {
      sheet.deleteRow(r + 1);
    }
  }
}

function resolveAttachmentUrl_(payload, urlField) {
  if (!payload.attachment) {
    return String(payload[urlField] || '').trim();
  }

  var attachment = payload.attachment;
  var fileName = String(attachment.fileName || '').split(/[\\/]/).pop().trim();
  var contentBase64 = String(attachment.contentBase64 || '').trim();
  if (!fileName || !contentBase64 || contentBase64.length > 4 * Math.ceil(MAX_UPLOAD_BYTES / 3)) {
    throw new Error('File tidak valid atau melebihi batas ukuran 3 MB.');
  }

  var extensionMatch = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  var extension = extensionMatch ? extensionMatch[1] : '';
  var mimeTypes = {
    pdf: 'application/pdf',
    csv: 'text/csv',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
  };
  if (!mimeTypes[extension]) {
    throw new Error('Format file tidak didukung. Gunakan PDF, Office, CSV, JPG, atau PNG.');
  }

  var bytes;
  try {
    bytes = Utilities.base64Decode(contentBase64);
  } catch (error) {
    throw new Error('Isi file tidak dapat dibaca.');
  }
  if (bytes.length === 0) {
    throw new Error('File kosong tidak dapat di-upload.');
  }
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file maksimal 3 MB.');
  }

  var safeName = fileName.replace(/[\\/:*?"<>|]/g, '_').replace(/[\r\n]/g, '').slice(0, 180);
  var blob = Utilities.newBlob(bytes, mimeTypes[extension], safeName);
  var file = DriveApp.getFolderById(DRIVE_UPLOAD_FOLDER_ID).createFile(blob);
  return file.getUrl();
}

function generateId_(prefix) {
  return prefix + '_' + Utilities.getUuid().slice(0, 8);
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
