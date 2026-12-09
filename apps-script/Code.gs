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
    'vendorArchivedAt',
    'vendorArchivedBy',
  ],
};

var SCHEMA_CACHE_KEY = 'schema:vendor-archive:v1';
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

    ensureSheetsForRequest_(ss);

    if (action === 'verifyAndBootstrap' && payload.forceRefresh) {
      CacheService.getScriptCache().remove('bootstrap:v2');
    } else if (action !== 'verifyAndBootstrap' && action !== 'getHistoryData') {
      CacheService.getScriptCache().remove('bootstrap:v2');
    }

    if (action === 'verifyAndBootstrap') {
      return jsonOut({
        ok: true,
        data: getCachedBootstrap_(ss, effectiveUser),
      });
    }

    if (action === 'getHistoryData') {
      return jsonOut({
        ok: true,
        data: buildHistoryData_(ss),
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
        return mutationResponse_(ss, effectiveUser, body, { category: existingCat });
      }
      var newCat = {
        id: generateId_('cat'),
        name: catName,
        createdAt: new Date().toISOString(),
      };
      appendObject_(ss.getSheetByName('categories'), SHEET_SCHEMAS.categories, newCat);
      return mutationResponse_(ss, effectiveUser, body, { category: newCat });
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
      return mutationResponse_(ss, effectiveUser, body, { id: categoryId });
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
      return mutationResponse_(ss, effectiveUser, body, { project: projectToResponse_(newProject) });
    }

    if (action === 'updateProject') {
      var projId = String(payload.id || '').trim();
      var updatedName = String(payload.name || '').trim();
      if (!projId || !updatedName) {
        return jsonOut({ ok: false, code: 'VALIDATION_ERROR', message: 'Data proyek tidak lengkap.' });
      }
      var updatedProjectUrl = resolveAttachmentUrl_(payload, 'comparisonSheetUrl');
      updateById_(ss.getSheetByName('projects'), SHEET_SCHEMAS.projects, projId, {
        name: updatedName,
        comparisonSheetUrl: updatedProjectUrl,
      });
      return mutationResponse_(ss, effectiveUser, body, {
        project: { id: projId, comparisonSheetUrl: updatedProjectUrl },
      });
    }

    if (action === 'archiveProject' || action === 'unarchiveProject') {
      if (action === 'unarchiveProject' && effectiveUser.role !== 'requester') {
        return jsonOut({
          ok: false,
          code: 'FORBIDDEN',
          message: 'Hanya pengguna dengan peran Requester yang dapat mengembalikan proyek.',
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
      var projectArchiveTime = isArchiveAction ? new Date().toISOString() : '';
      updateById_(projectSheet, SHEET_SCHEMAS.projects, projectIdToArchive, {
        archivedAt: projectArchiveTime,
        archivedBy: isArchiveAction ? effectiveUser.email : '',
      });
      return mutationResponse_(ss, effectiveUser, body, {
        projectId: projectIdToArchive,
        archivedAt: projectArchiveTime || null,
        archivedBy: isArchiveAction ? effectiveUser.email : null,
      });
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
      return mutationResponse_(ss, effectiveUser, body, { vendor: newVendor });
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
      return mutationResponse_(ss, effectiveUser, body, { id: editVendorId });
    }

    if (action === 'deleteVendor') {
      var delVendorId = String(payload.id || '').trim();
      deleteById_(ss.getSheetByName('vendors'), delVendorId);
      deleteQuotesWhere_(ss.getSheetByName('quotes'), function (q) {
        return String(q.vendorId) === delVendorId && !q.archivedAt;
      });
      return mutationResponse_(ss, effectiveUser, body, { id: delVendorId });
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
        vendorArchivedAt: '',
        vendorArchivedBy: '',
        createdAt: new Date().toISOString(),
        createdBy: effectiveUser.email,
      };
      appendObject_(ss.getSheetByName('quotes'), SHEET_SCHEMAS.quotes, newQuote);
      return mutationResponse_(ss, effectiveUser, body, { quote: quoteToResponse_(newQuote) });
    }

    if (action === 'updateQuote') {
      var uQuoteId = String(payload.id || '').trim();
      var updateQuoteSheet = ss.getSheetByName('quotes');
      var quoteToUpdate = readSheetObjects_(updateQuoteSheet).filter(function (quote) {
        return String(quote.id) === uQuoteId;
      })[0];
      if (!quoteToUpdate) {
        return jsonOut({ ok: false, code: 'NOT_FOUND', message: 'Penawaran tidak ditemukan.' });
      }
      if (quoteToUpdate.vendorArchivedAt || quoteToUpdate.archivedAt) {
        return jsonOut({ ok: false, code: 'QUOTE_ARCHIVED', message: 'Penawaran arsip harus dikembalikan sebelum diedit.' });
      }
      var uAmount = payload.amount === null || payload.amount === '' || payload.amount === undefined ? '' : Number(payload.amount);
      var updatedQuoteUrl = resolveAttachmentUrl_(payload, 'originalQuoteUrl');
      var updatedQuoteStatus = String(payload.status || 'submitted');
      var updatedQuoteNotes = String(payload.notes || '').trim();
      updateById_(updateQuoteSheet, SHEET_SCHEMAS.quotes, uQuoteId, {
        amount: isNaN(uAmount) ? '' : uAmount,
        status: updatedQuoteStatus,
        notes: updatedQuoteNotes,
        originalQuoteUrl: updatedQuoteUrl,
      });
      return mutationResponse_(ss, effectiveUser, body, {
        quote: {
          id: uQuoteId,
          amount: isNaN(uAmount) || uAmount === '' ? null : uAmount,
          status: updatedQuoteStatus,
          notes: updatedQuoteNotes,
          originalQuoteUrl: updatedQuoteUrl,
        },
      });
    }

    if (action === 'deleteQuote') {
      var dQuoteId = String(payload.id || '').trim();
      var deleteQuoteSheet = ss.getSheetByName('quotes');
      var quoteToDelete = readSheetObjects_(deleteQuoteSheet).filter(function (quote) {
        return String(quote.id) === dQuoteId;
      })[0];
      if (!quoteToDelete) {
        return jsonOut({ ok: false, code: 'NOT_FOUND', message: 'Penawaran tidak ditemukan.' });
      }
      if (quoteToDelete.vendorArchivedAt || quoteToDelete.archivedAt) {
        return jsonOut({ ok: false, code: 'QUOTE_ARCHIVED', message: 'Penawaran arsip harus dikembalikan sebelum dihapus.' });
      }
      deleteById_(deleteQuoteSheet, dQuoteId);
      return mutationResponse_(ss, effectiveUser, body, { id: dQuoteId });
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
      if (target.archivedAt || target.vendorArchivedAt) {
        return jsonOut({ ok: false, code: 'QUOTE_ARCHIVED', message: 'Penawaran arsip tidak dapat disetujui.' });
      }
      var nowIso = new Date().toISOString();
      updateRows_(quotesSheet, function (q) {
        if (String(q.projectId) === String(target.projectId) && String(q.categoryId) === String(target.categoryId) && !q.archivedAt && !q.vendorArchivedAt) {
          if (String(q.id) === targetQuoteId) {
            return {
              status: 'approved',
              approvedAt: nowIso,
              approvedBy: effectiveUser.email,
            };
          }
          return {
            status: 'rejected',
            approvedAt: '',
            approvedBy: '',
          };
        }
        return null;
      });
      return mutationResponse_(ss, effectiveUser, body, {
        quoteId: targetQuoteId,
        projectId: String(target.projectId),
        categoryId: String(target.categoryId),
        approvedAt: nowIso,
        approvedBy: effectiveUser.email,
      });
    }

    if (action === 'cancelApproval') {
      if (effectiveUser.role !== 'approver') {
        return jsonOut({ ok: false, code: 'FORBIDDEN', message: 'Hanya pengguna dengan peran Approver yang dapat membatalkan persetujuan.' });
      }
      var cProjId = String(payload.projectId || '').trim();
      var cCatId = String(payload.categoryId || '').trim();
      var qSheet = ss.getSheetByName('quotes');
      updateRows_(qSheet, function (q) {
        if (String(q.projectId) === cProjId && String(q.categoryId) === cCatId && !q.archivedAt && !q.vendorArchivedAt) {
          if (q.status === 'approved' || q.status === 'rejected') {
            return {
              status: 'submitted',
              approvedAt: '',
              approvedBy: '',
            };
          }
        }
        return null;
      });
      return mutationResponse_(ss, effectiveUser, body, { projectId: cProjId, categoryId: cCatId });
    }

    if (action === 'archivePackage') {
      var aProjId = String(payload.projectId || '').trim();
      var aCatId = String(payload.categoryId || '').trim();
      var archSheet = ss.getSheetByName('quotes');
      var archTime = new Date().toISOString();
      updateRows_(archSheet, function (q) {
        if (String(q.projectId) === aProjId && String(q.categoryId) === aCatId && !q.archivedAt) {
          return {
            archivedAt: archTime,
            archivedBy: effectiveUser.email,
          };
        }
        return null;
      });
      return mutationResponse_(ss, effectiveUser, body, {
        projectId: aProjId,
        categoryId: aCatId,
        archivedAt: archTime,
        archivedBy: effectiveUser.email,
      });
    }

    if (action === 'archiveVendorQuote' || action === 'unarchiveVendorQuote') {
      var vendorQuoteId = String(payload.quoteId || '').trim();
      var vendorQuoteSheet = ss.getSheetByName('quotes');
      var vendorQuote = readSheetObjects_(vendorQuoteSheet).filter(function (quote) {
        return String(quote.id) === vendorQuoteId;
      })[0];
      if (!vendorQuoteId || !vendorQuote) {
        return jsonOut({ ok: false, code: 'NOT_FOUND', message: 'Penawaran vendor tidak ditemukan.' });
      }
      if (vendorQuote.archivedAt) {
        return jsonOut({
          ok: false,
          code: 'QUOTE_IN_HISTORY',
          message: 'Penawaran berada di History. Pulihkan paket dari History terlebih dahulu.',
        });
      }
      var vendorQuoteProject = readSheetObjects_(ss.getSheetByName('projects')).filter(function (project) {
        return String(project.id) === String(vendorQuote.projectId);
      })[0];
      if (!vendorQuoteProject || vendorQuoteProject.archivedAt) {
        return jsonOut({
          ok: false,
          code: 'PROJECT_ARCHIVED',
          message: 'Penawaran pada proyek arsip tidak dapat diubah.',
        });
      }
      var vendorArchiveTime = action === 'archiveVendorQuote' ? new Date().toISOString() : '';
      updateById_(vendorQuoteSheet, SHEET_SCHEMAS.quotes, vendorQuoteId, {
        vendorArchivedAt: vendorArchiveTime,
        vendorArchivedBy: action === 'archiveVendorQuote' ? effectiveUser.email : '',
      });
      vendorQuote.vendorArchivedAt = vendorArchiveTime;
      vendorQuote.vendorArchivedBy = action === 'archiveVendorQuote' ? effectiveUser.email : '';
      return mutationResponse_(ss, effectiveUser, body, {
        quote: quoteToResponse_(vendorQuote),
      });
    }

    if (action === 'unarchivePackage') {
      if (effectiveUser.role !== 'approver') {
        return jsonOut({ ok: false, code: 'FORBIDDEN', message: 'Hanya pengguna dengan peran Approver yang dapat mengembalikan arsip.' });
      }
      var uProjId = String(payload.projectId || '').trim();
      var uCatId = String(payload.categoryId || '').trim();
      var unarchSheet = ss.getSheetByName('quotes');
      updateRows_(unarchSheet, function (q) {
        if (String(q.projectId) === uProjId && String(q.categoryId) === uCatId && q.archivedAt) {
          return {
            archivedAt: '',
            archivedBy: '',
          };
        }
        return null;
      });
      return mutationResponse_(ss, effectiveUser, body, { projectId: uProjId, categoryId: uCatId });
    }

    return jsonOut({ ok: false, code: 'UNKNOWN_ACTION', message: 'Aksi tidak dikenali.' });
  } catch (err) {
    return jsonOut({ ok: false, code: 'SERVER_ERROR', message: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function mutationResponse_(ss, userProfile, body, data) {
  if (Number(body.payload && body.payload._clientVersion) === 2) {
    return jsonOut({ ok: true, data: data });
  }

  var legacyData = {};
  Object.keys(data).forEach(function (key) {
    legacyData[key] = data[key];
  });
  legacyData.bootstrap = buildBootstrap_(ss, userProfile);
  return jsonOut({ ok: true, data: legacyData });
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
    } else {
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

function ensureSheetsForRequest_(ss) {
  var cache = CacheService.getScriptCache();
  if (cache.get(SCHEMA_CACHE_KEY) === 'ready') return;
  ensureSheets_(ss);
  cache.put(SCHEMA_CACHE_KEY, 'ready', 21600);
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
  var projectRows = readSheetObjects_(ss.getSheetByName('projects'));
  var projects = projectRows.map(projectToResponse_);
  var archivedProjectIds = Object.create(null);
  projects.forEach(function (project) {
    if (project.archivedAt) archivedProjectIds[project.id] = true;
  });

  var activeQuotes = [];
  var archiveProjectIds = Object.create(null);
  var archivedPackageProjectIds = Object.create(null);
  var vendorSummaries = Object.create(null);
  readSheetObjects_(ss.getSheetByName('quotes')).forEach(function (quote) {
    var projectId = String(quote.projectId || '');
    var vendorId = String(quote.vendorId || '');
    var isProjectArchived = Boolean(archivedProjectIds[projectId]);
    var isQuoteArchived = Boolean(quote.archivedAt);

    if (isProjectArchived || isQuoteArchived) archiveProjectIds[projectId] = true;
    if (isQuoteArchived && !isProjectArchived) archivedPackageProjectIds[projectId] = true;
    if (!isProjectArchived && !isQuoteArchived) activeQuotes.push(quoteToResponse_(quote));

    if (!vendorSummaries[vendorId]) {
      vendorSummaries[vendorId] = {
        vendorId: vendorId,
        approvedProjectIds: [],
        approvedProjectIdsSeen: Object.create(null),
        archivedUnchosenCount: 0,
      };
    }
    var summary = vendorSummaries[vendorId];
    if (quote.status === 'approved' && !summary.approvedProjectIdsSeen[projectId]) {
      summary.approvedProjectIdsSeen[projectId] = true;
      summary.approvedProjectIds.push(projectId);
    }
    if ((isProjectArchived || isQuoteArchived) && quote.status !== 'approved') {
      summary.archivedUnchosenCount++;
    }
  });

  var vendorHistorySummaries = Object.keys(vendorSummaries).map(function (vendorId) {
    var summary = vendorSummaries[vendorId];
    return {
      vendorId: summary.vendorId,
      approvedProjectIds: summary.approvedProjectIds,
      archivedUnchosenCount: summary.archivedUnchosenCount,
    };
  });

  return {
    userProfile: userProfile,
    categories: readSheetObjects_(ss.getSheetByName('categories')).map(function (c) {
      return {
        id: String(c.id || ''),
        name: String(c.name || '').trim(),
        createdAt: String(c.createdAt || ''),
      };
    }),
    projects: projects,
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
    quotes: activeQuotes,
    archivedProjectCount: Object.keys(archiveProjectIds).length,
    archivedPackageProjectIds: Object.keys(archivedPackageProjectIds),
    vendorHistorySummaries: vendorHistorySummaries,
  };
}

function getCachedBootstrap_(ss, userProfile) {
  var cache = CacheService.getScriptCache();
  var cacheKey = 'bootstrap:v2';
  var cached = cache.get(cacheKey);
  if (cached) {
    try {
      var cachedBootstrap = JSON.parse(cached);
      cachedBootstrap.userProfile = userProfile;
      return cachedBootstrap;
    } catch (error) {
      console.error('Invalid bootstrap cache; rebuilding.', error);
      cache.remove(cacheKey);
    }
  }

  var bootstrap = buildBootstrap_(ss, userProfile);
  var cacheableBootstrap = JSON.parse(JSON.stringify(bootstrap));
  delete cacheableBootstrap.userProfile;
  var serialized = JSON.stringify(cacheableBootstrap);
  if (Utilities.newBlob(serialized).getBytes().length <= 95000) {
    cache.put(cacheKey, serialized, 1800);
  }
  return bootstrap;
}

function buildHistoryData_(ss) {
  var projectRows = readSheetObjects_(ss.getSheetByName('projects'));
  var projectArchivedIds = Object.create(null);
  projectRows.forEach(function (project) {
    if (project.archivedAt) projectArchivedIds[String(project.id || '')] = true;
  });

  var quotes = readSheetObjects_(ss.getSheetByName('quotes'));
  var historyProjectIds = Object.create(null);
  Object.keys(projectArchivedIds).forEach(function (projectId) {
    historyProjectIds[projectId] = true;
  });
  quotes.forEach(function (quote) {
    if (quote.archivedAt) historyProjectIds[String(quote.projectId || '')] = true;
  });

  return {
    projects: projectRows
      .filter(function (project) {
        return Boolean(historyProjectIds[String(project.id || '')]);
      })
      .map(projectToResponse_),
    quotes: quotes
      .filter(function (quote) {
        var projectId = String(quote.projectId || '');
        return Boolean(quote.archivedAt) || Boolean(projectArchivedIds[projectId]);
      })
      .map(quoteToResponse_),
  };
}

function projectToResponse_(project) {
  return {
    id: String(project.id || ''),
    name: String(project.name || '').trim(),
    comparisonSheetUrl: String(project.comparisonSheetUrl || '').trim(),
    createdAt: String(project.createdAt || ''),
    createdBy: String(project.createdBy || ''),
    archivedAt: project.archivedAt ? String(project.archivedAt) : null,
    archivedBy: project.archivedBy ? String(project.archivedBy) : null,
  };
}

function quoteToResponse_(quote) {
  return {
    id: String(quote.id || ''),
    projectId: String(quote.projectId || ''),
    vendorId: String(quote.vendorId || ''),
    categoryId: String(quote.categoryId || ''),
    amount: quote.amount === '' || quote.amount === null || quote.amount === undefined ? null : Number(quote.amount),
    status: String(quote.status || 'submitted'),
    notes: String(quote.notes || ''),
    originalQuoteUrl: String(quote.originalQuoteUrl || ''),
    approvedAt: quote.approvedAt ? String(quote.approvedAt) : null,
    approvedBy: quote.approvedBy ? String(quote.approvedBy) : null,
    archivedAt: quote.archivedAt ? String(quote.archivedAt) : null,
    archivedBy: quote.archivedBy ? String(quote.archivedBy) : null,
    vendorArchivedAt: quote.vendorArchivedAt ? String(quote.vendorArchivedAt) : null,
    vendorArchivedBy: quote.vendorArchivedBy ? String(quote.vendorArchivedBy) : null,
    createdAt: String(quote.createdAt || ''),
    createdBy: String(quote.createdBy || ''),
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
    items.push(sheetRowToObject_(headers, row));
  }
  return items;
}

function sheetRowToObject_(headers, row) {
  var obj = {};
  for (var c = 0; c < headers.length; c++) {
    obj[headers[c]] = row[c];
  }
  return obj;
}

function appendObject_(sheet, headers, obj) {
  var row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
}

function updateById_(sheet, headers, id, patch) {
  return updateRows_(sheet, function (row) {
    return String(row.id) === String(id) ? patch : null;
  }) > 0;
}

function updateRows_(sheet, patchForRow) {
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return 0;

  var headers = values[0].map(function (header) {
    return String(header).trim();
  });
  var changesByColumn = {};
  var updatedRowCount = 0;

  for (var r = 1; r < values.length; r++) {
    var patch = patchForRow(sheetRowToObject_(headers, values[r]));
    if (!patch) continue;

    var rowUpdated = false;
    Object.keys(patch).forEach(function (key) {
      var column = headers.indexOf(key);
      if (column === -1) return;

      var value = patch[key] === undefined || patch[key] === null ? '' : patch[key];
      values[r][column] = value;
      if (!changesByColumn[column]) changesByColumn[column] = [];
      changesByColumn[column].push({ row: r, value: value });
      rowUpdated = true;
    });
    if (rowUpdated) updatedRowCount++;
  }

  Object.keys(changesByColumn).forEach(function (columnKey) {
    var column = Number(columnKey);
    var changes = changesByColumn[columnKey];
    var runStart = changes[0].row;
    var previousRow = runStart;
    var runValues = [[changes[0].value]];

    for (var i = 1; i < changes.length; i++) {
      if (changes[i].row === previousRow + 1) {
        runValues.push([changes[i].value]);
      } else {
        sheet.getRange(runStart + 1, column + 1, runValues.length, 1).setValues(runValues);
        runStart = changes[i].row;
        runValues = [[changes[i].value]];
      }
      previousRow = changes[i].row;
    }

    sheet.getRange(runStart + 1, column + 1, runValues.length, 1).setValues(runValues);
  });

  return updatedRowCount;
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
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return;
  var headers = values[0].map(function (header) {
    return String(header).trim();
  });
  var deleteStart = 0;
  var deleteEnd = 0;

  for (var r = values.length - 1; r >= 1; r--) {
    if (!predicate(sheetRowToObject_(headers, values[r]))) continue;

    var sheetRow = r + 1;
    if (deleteStart === 0) {
      deleteStart = sheetRow;
      deleteEnd = sheetRow;
    } else if (sheetRow === deleteStart - 1) {
      deleteStart = sheetRow;
    } else {
      sheet.deleteRows(deleteStart, deleteEnd - deleteStart + 1);
      deleteStart = sheetRow;
      deleteEnd = sheetRow;
    }
  }

  if (deleteStart > 0) {
    sheet.deleteRows(deleteStart, deleteEnd - deleteStart + 1);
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
