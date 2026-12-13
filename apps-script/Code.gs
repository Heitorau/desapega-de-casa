const SHEET_NAME = 'Anúncios';
const IMAGE_FOLDER_NAME = 'Desapega de Casa - Fotos';
const MAX_PHOTOS = 10;
const MAX_DESCRIPTION = 1000;
const HEADERS = ['id','nome','descricao','preco','whatsapp','fotos','status','criadoEm','segredoHash','categoria'];

function autorizarPermissoes() {
  // Execute manualmente no editor para conceder ao proprietário acesso à planilha e ao Drive.
  const spreadsheetName = SpreadsheetApp.getActiveSpreadsheet().getName();
  const driveName = DriveApp.getRootFolder().getName();
  return 'Permissões concedidas. Planilha: ' + spreadsheetName + '; Drive: ' + driveName;
}

function getSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('Vincule este script à planilha pelo menu Extensões > Apps Script.');
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME);

  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  let headers = sheet.getLastRow() ? sheet.getRange(1,1,1,lastColumn).getDisplayValues()[0] : [];
  if (!headers[0]) {
    sheet.clear();
    sheet.getRange(1,1,1,HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  HEADERS.forEach(header => {
    if (headers.indexOf(header) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(header);
      headers.push(header);
    }
  });
  sheet.setFrozenRows(1);
  return sheet;
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  try {
    const sheet = getSheet_();
    const values = sheet.getDataRange().getValues();
    if (values.length < 2) return json_({ok:true, anuncios:[]});
    const headers = values[0].map(String);
    const anuncios = values.slice(1).filter(row => row[headers.indexOf('id')]).map(row => {
      const get = name => row[headers.indexOf(name)];
      let fotos = [];
      try { fotos = JSON.parse(get('fotos') || '[]'); } catch (_) {}
      return {
        id:String(get('id')),
        nome:String(get('nome') || ''),
        descricao:String(get('descricao') || ''),
        preco:Number(get('preco') || 0),
        whatsapp:String(get('whatsapp') || ''),
        fotos:Array.isArray(fotos) ? fotos : [],
        status:String(get('status') || 'disponível'),
        criadoEm:get('criadoEm') instanceof Date ? get('criadoEm').toISOString() : String(get('criadoEm') || ''),
        categoria:String(get('categoria') || 'Outros')
      };
    });
    anuncios.sort((a,b) => {
      if (a.status === 'disponível' && b.status !== 'disponível') return -1;
      if (b.status === 'disponível' && a.status !== 'disponível') return 1;
      return new Date(b.criadoEm) - new Date(a.criadoEm);
    });
    return json_({ok:true, anuncios:anuncios});
  } catch (error) {
    return json_({ok:false, erro:String(error.message || error)});
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || !e.postData.contents) throw new Error('Envie os dados da operação.');
    if (e.postData.contents.length > 18000000) throw new Error('Fotos muito grandes. Reduza a quantidade ou o tamanho das imagens.');
    const data = JSON.parse(e.postData.contents);
    const sheet = getSheet_();
    lock.waitLock(10000);

    if (data.acao === 'publicar') {
      const nome = String(data.nome || '').trim();
      const descricao = String(data.descricao || '').trim();
      const preco = Number(data.preco);
      const whatsapp = String(data.whatsapp || '').replace(/\D/g,'');
      const categoria = String(data.categoria || 'Outros').slice(0,40);
      const segredo = String(data.segredo || '');
      const incomingPhotos = Array.isArray(data.fotos) ? data.fotos : [];

      if (!nome || nome.length > 100) throw new Error('Nome inválido (máximo 100 caracteres).');
      if (!descricao || descricao.length > MAX_DESCRIPTION) throw new Error('Descrição inválida (máximo 1000 caracteres).');
      if (!Number.isFinite(preco) || preco < 0 || preco > 100000000) throw new Error('Preço inválido.');
      if (whatsapp.length < 10 || whatsapp.length > 15) throw new Error('WhatsApp inválido. Use DDD e número.');
      if (incomingPhotos.length > MAX_PHOTOS) throw new Error('O limite é 10 fotos.');
      if (segredo.length < 24 || segredo.length > 200) throw new Error('Código de gerenciamento inválido.');

      const photoUrls = incomingPhotos.map(savePhoto_);
      const id = Utilities.getUuid();
      const row = {
        id:id, nome:nome, descricao:descricao, preco:preco, whatsapp:whatsapp,
        fotos:JSON.stringify(photoUrls), status:'disponível', criadoEm:new Date(),
        segredoHash:hash_(segredo), categoria:categoria
      };
      appendObject_(sheet, row);
      return json_({ok:true, id:id});
    }

    if (data.acao === 'alterarStatus' || data.acao === 'remover') {
      const id = String(data.id || '');
      const secret = String(data.segredo || '');
      if (!id || !secret) throw new Error('ID ou código de gerenciamento ausente.');
      if (data.acao === 'alterarStatus' &&
          ['disponível','esgotado','pausado'].indexOf(String(data.status)) === -1) {
        throw new Error('Status inválido.');
      }

      const values = sheet.getDataRange().getValues();
      const headers = values[0].map(String);
      const idColumn = headers.indexOf('id');
      const secretColumn = headers.indexOf('segredoHash');
      let rowNumber = -1;
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][idColumn]) === id) { rowNumber = i + 1; break; }
      }
      if (rowNumber < 2) throw new Error('Anúncio não encontrado.');
      if (String(sheet.getRange(rowNumber, secretColumn + 1).getValue()) !== hash_(secret)) {
        throw new Error('Código de gerenciamento incorreto. Use o navegador onde publicou o anúncio.');
      }

      if (data.acao === 'remover') sheet.deleteRow(rowNumber);
      else sheet.getRange(rowNumber, headers.indexOf('status') + 1).setValue(String(data.status));
      return json_({ok:true});
    }

    throw new Error('Ação desconhecida.');
  } catch (error) {
    return json_({ok:false, erro:String(error.message || error)});
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function appendObject_(sheet, object) {
  const headers = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  sheet.appendRow(headers.map(header => Object.prototype.hasOwnProperty.call(object, header) ? object[header] : ''));
}

function savePhoto_(value) {
  const photo = String(value || '');
  if (/^https:\/\/.+/i.test(photo) && photo.length <= 2000) return photo;
  const match = photo.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) throw new Error('Foto inválida. Envie JPG, PNG ou WebP.');
  if (match[2].length > 2200000) throw new Error('Uma foto ficou grande demais. Tente uma imagem menor.');

  const properties = PropertiesService.getScriptProperties();
  let folderId = properties.getProperty('PHOTO_FOLDER_ID');
  let folder;
  if (folderId) {
    try { folder = DriveApp.getFolderById(folderId); } catch (_) { folder = null; }
  }
  if (!folder) {
    const folders = DriveApp.getFoldersByName(IMAGE_FOLDER_NAME);
    folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(IMAGE_FOLDER_NAME);
    properties.setProperty('PHOTO_FOLDER_ID', folder.getId());
  }

  const mime = 'image/' + match[1].toLowerCase();
  const extension = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const blob = Utilities.newBlob(Utilities.base64Decode(match[2]), mime, Utilities.getUuid() + '.' + extension);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
}

function hash_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
  return bytes.map(byte => ('0' + (byte & 255).toString(16)).slice(-2)).join('');
}
