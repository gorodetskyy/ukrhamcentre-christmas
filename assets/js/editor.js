/* ==========================================================================
   Ukrainian HAM (Cambridge, UK) - In-Site Visual Editor Mode v2 (Christmas)
   Salted SHA-256 password gate via quiet footer button.
   Updates only inner .container nodes so snowfall (z-index: 0), 3D sleigh
   corridor (z-index: 1), and 3D Santa hats (z-index: 3) stay 100% alive.
   Full UA/EN UI parity, single-row mobile bar, aligned 2-col forms,
   complete inline coverage across all 13 bilingual page pairs.
   ========================================================================== */

(function () {
  'use strict';

  var AUTH_SALT = 'ukrham-editor-v2:';
  var AUTH_HASH = '97e11a86bcfd1318a5d32ce0573c1b47477d534a6b9f40576fe596d28845144b';
  var SESSION_KEY = 'ukrham_xmas_editor_unlocked';
  var GUARDRAIL_KEY = 'ukrham_xmas_editor_guardrail_unlocked';
  var UI_LANG_KEY = 'ukrham_xmas_editor_ui_lang';
  var HAS_EDITS_KEY = 'ukrham_xmas_cms_has_edits';
  var DB_NAME = 'ukrham_xmas_cms_v1';
  var DB_STORE = 'kv';

  var mainEl = null;
  var pageKey = 'home';
  var siteLang = 'en';
  var rootRel = '../';
  var dataVer = '1';

  var editorActive = false;
  var guardrailUnlocked = false;
  var uiLang = 'en';
  var dirtyForm = false;
  var wrongAttempts = 0;
  var lockUntil = 0;

  var baseData = null;
  var storeState = null;
  var uiRoot = null;
  var barEl = null;
  var toastEl = null;
  var toastTimer = null;
  var activeBackdrop = null;

  // --------------------------------------------------------------------------
  // Pure-JS SHA-256 Fallback + SubtleCrypto
  // --------------------------------------------------------------------------
  function sha256Fallback(ascii) {
    function rightRotate(v, amount) {
      return (v >>> amount) | (v << (32 - amount));
    }
    var mathPow = Math.pow;
    var maxWord = mathPow(2, 32);
    var result = '';
    var words = [];
    var asciiBitLength = ascii.length * 8;
    var hash = [];
    var k = [];
    var primeCounter = 0;
    var isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (var i = 0; i < 313; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (var idx = 0; idx < ascii.length; idx++) {
      var code = ascii.charCodeAt(idx);
      words[idx >> 2] |= code << (((3 - idx) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (var j = 0; j < words.length; ) {
      var w = words.slice(j, (j += 16));
      var oldHash = hash.slice(0);
      hash = hash.slice(0, 8);
      for (var t = 0; t < 64; t++) {
        var w15 = w[t - 15];
        var w2 = w[t - 2];
        var a = hash[0];
        var e = hash[4];
        var temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[t] +
          (w[t] =
            t < 16
              ? w[t]
              : (w[t - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[t - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        var temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (var c = 0; c < 8; c++) {
        hash[c] = (hash[c] + oldHash[c]) | 0;
      }
    }
    for (var hIdx = 0; hIdx < 8; hIdx++) {
      for (var s = 3; s + 1; s--) {
        var b = (hash[hIdx] >> (s * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
      var bytes = new TextEncoder().encode(str);
      return window.crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
        return Array.prototype.map
          .call(new Uint8Array(buf), function (x) {
            return ('00' + x.toString(16)).slice(-2);
          })
          .join('');
      });
    }
    return Promise.resolve(sha256Fallback(unescape(encodeURIComponent(str))));
  }

  // --------------------------------------------------------------------------
  // IndexedDB Persistence
  // --------------------------------------------------------------------------
  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      var req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('DB open failed')); };
    });
  }

  function dbGet(key) {
    return openDb()
      .then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(DB_STORE, 'readonly');
          var req = tx.objectStore(DB_STORE).get(key);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { reject(req.error); };
        });
      })
      .catch(function () { return null; });
  }

  function dbSet(key, val) {
    return openDb()
      .then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).put(val, key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { reject(tx.error); };
        });
      })
      .catch(function () { return false; });
  }

  function dbClearAll() {
    return openDb()
      .then(function (db) {
        return new Promise(function (resolve) {
          var tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).clear();
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        });
      })
      .catch(function () { return false; });
  }

  // --------------------------------------------------------------------------
  // Complete Bilingual UI Dictionary (100% UK and 100% EN, Zero Mixed Labels)
  // --------------------------------------------------------------------------
  var STRINGS = {
    uk: {
      mode_badge: 'Режим редагування',
      menu_mob: 'Меню ▾',
      nav_overview: 'Огляд',
      nav_add_event: '+ Подія',
      nav_projects: 'Проєкти і Дайджест',
      nav_pages: 'Сторінки і фото',
      nav_enquiries: 'Заявки',
      btn_help: '? Довідка',
      btn_help_short: '?',
      btn_exit: 'Вийти',
      login_title: 'Вхід у режим редагування',
      login_lead: 'Введіть пароль, щоб редагувати події, проєкти, фото та тексти прямо на сторінках сайту.',
      login_placeholder: 'Пароль доступу',
      login_submit: 'Увійти',
      login_cancel: 'Скасувати',
      login_err: 'Невірний пароль. Спробуйте ще раз.',
      login_rate: 'Забагато спроб. Зачекайте 30 секунд і спробуйте знову.',
      btn_save: 'Зберегти зміни',
      btn_publish_event: 'Опублікувати подію',
      btn_cancel: 'Скасувати',
      btn_close: '✕ Закрити',
      btn_undo: 'Скасувати цю зміну (Відкат)',
      btn_copy_ua: 'З UA ->',
      btn_edit: 'Редагувати',
      btn_edit_text: 'Редагувати текст (UA | EN)',
      btn_edit_section: 'Редагувати блок',
      btn_edit_direct: 'Редагувати прямі контакти',
      btn_replace_photo: 'Замінити фото',
      btn_photo_short: 'Фото',
      btn_open_page: 'Перейти на сторінку ->',
      btn_add_project: '+ Додати проєкт',
      btn_add_event: '+ Додати подію',
      btn_add_person: '+ Додати учасника',
      btn_add_milestone: '+ Додати віху',
      btn_add_rubric: '+ Додати рубрику',
      btn_add_stage: '+ Додати етап',
      btn_add_member: '+ Додати члена комітету',
      btn_add_work: '+ Додати твір',
      btn_add_role: '+ Додати роль',
      btn_add_faq: '+ Додати питання',
      btn_add_card: '+ Додати картку',
      btn_add_fund: '+ Додати фонд',
      btn_add_object: '+ Додати мету',
      btn_add_policy: '+ Додати політику',
      btn_archive: 'В архів',
      btn_restore: 'У майбутні',
      btn_home_on: 'На головній ✓',
      btn_home_off: 'Показати на головній',
      btn_hide: 'Приховати',
      btn_show: 'Показати',
      btn_delete: 'Видалити',
      confirm_delete: 'Видалити назавжди? Порада: краще натиснути «Приховати» або «В архів».',
      saved_toast: 'Зміни збережено для UA та EN.',
      undo_toast: 'Попередню версію відновлено.',
      guardrail_locked: 'Захищено (Charity Guardrail): розблокувати для правок',
      guardrail_confirm: 'Цей блок містить юридичні або благодійні дані (Donate, Governance, Рада опікунів, Контакти). Розблокувати редагування на цю сесію?',
      guardrail_unlocked_msg: 'Захищені благодійні розділи розблоковано на цю сесію.',
      unsaved_confirm: 'У вас є незбережені зміни. Закрити без збереження?',
      overview_title: 'Швидкі дії редактора',
      overview_lead: 'Редагуйте будь-який блок прямо на сторінці або оберіть швидку дію нижче. Будь-яку помилку можна скасувати в 1 клік.',
      stat_upcoming: 'Майбутніх подій',
      stat_projects: 'Активних проєктів',
      stat_enquiries: 'Нових заявок',
      stat_revisions: 'Збережених версій',
      qa_event_t: '+ Додати подію за 60 секунд',
      qa_event_d: 'Нова зустріч, концерт чи курс із автокнопкою календаря (.ics)',
      qa_photo_t: 'Замінити фото',
      qa_photo_d: 'Сітка всіх фото цієї сторінки (автостиснення <=250 КБ)',
      qa_page_t: 'Редагувати сторінку',
      qa_page_d: 'Тексти UA і EN пліч-о-пліч на одному екрані',
      qa_proj_t: 'Проєкти / Історія / Дайджест',
      qa_proj_d: '16 проєктів, Наша історія, Дайджест і «Білий Птах»',
      qa_enq_t: 'Заявки з сайту',
      qa_enq_d: 'Повідомлення з форми контактів',
      tools_title: 'Історія версій та резервна копія',
      persistence_note: 'Усі правки миттєво зберігаються у цьому браузері для EN та UA. Щоб опублікувати їх для всіх відвідувачів світу, збережіть JSON-бекап і передайте адміністратору.',
      btn_revisions: 'Історія змін і відкат',
      btn_export: 'Зберегти JSON-бекап',
      btn_import: 'Завантажити JSON-бекап',
      danger_title: 'Скидання локальних змін',
      danger_desc: 'Повернути початкову опубліковану версію сайту та очистити локальні правки.',
      btn_reset: 'Скинути до оригіналу',
      reset_confirm: 'Скинути всі локальні правки і повернути початкову опубліковану версію сайту?',
      export_done: 'Резервну копію JSON завантажено.',
      import_done: 'Резервну копію JSON застосовано до сайту.',
      import_err: 'Невірний формат файлу JSON.',
      select_page_lbl: 'Сторінка для редагування',
      enq_all: 'Усі',
      enq_new: 'Нові',
      enq_progress: 'В роботі',
      enq_closed: 'Опрацьовані',
      enq_mark_done: 'Опрацьовано',
      enq_mark_prog: 'В роботу',
      enq_empty: 'За обраним фільтром заявок поки немає. Коли відвідувач надішле форму на сторінці «Контакти», заявка з\'явиться тут.',
      no_revs: 'Поки що немає збережених версій для відкату.',
      help_title: 'Довідка за 60 секунд',
      help_search: 'Пошук (наприклад: фото, подія, відкат, архів, бекап)...',
      tip_photo: 'Можна завантажувати великі фото з телефону (8-12 МБ): браузер автоматично стисне їх до <=1600px та <=250 КБ і оновить на UA та EN.',
      tip_ics: 'Дата автоматично створює робочу кнопку «Додати в календар (.ics)» і посилання Google Calendar.',
      fw_cohesion: 'Заблоковано правилом Charity Commission: замініть заборонене формулювання на "community development".',
      fw_opsec: 'Заблоковано правилом приватності: не публікуйте особистий телефон, домашній індекс або банківський код. Використовуйте лише ukrhamcentre@gmail.com і Cambridge, United Kingdom.',
      // Form Field Labels (100% Ukrainian)
      lbl_title_uk: 'Назва (UA)',
      lbl_title_en: 'Назва (EN)',
      lbl_start_dt: 'Дата і час початку',
      lbl_end_dt: 'Час завершення (необов\'язково)',
      lbl_venue_uk: 'Місце проведення (UA)',
      lbl_venue_en: 'Місце проведення (EN)',
      ph_venue_uk: 'Центральна бібліотека Кембриджа',
      ph_venue_en: 'Cambridge Central Library',
      lbl_summary_uk: 'Короткий опис (UA)',
      lbl_summary_en: 'Короткий опис (EN)',
      lbl_photo_opt: 'Фото (необов\'язково)',
      lbl_portrait_opt: 'Портрет (необов\'язково)',
      lbl_period_uk: 'Період / місце (UA)',
      lbl_period_en: 'Період / місце (EN)',
      ph_period_uk: '2026 - дотепер',
      ph_period_en: '2026 - present',
      lbl_short_uk: 'Короткий текст для головної (UA)',
      lbl_short_en: 'Короткий текст для головної (EN)',
      lbl_body_uk: 'Повний опис (UA)',
      lbl_body_en: 'Повний опис (EN)',
      lbl_bullets_uk: 'Пункти списку (по 1 на рядок, UA)',
      lbl_bullets_en: 'Пункти списку (по 1 на рядок, EN)',
      lbl_paragraphs_uk: 'Абзаци тексту (порожній рядок між абзацами, UA)',
      lbl_paragraphs_en: 'Абзаци тексту (порожній рядок між абзацами, EN)',
      lbl_name_uk: 'Ім\'я (UA)',
      lbl_name_en: 'Ім\'я (EN)',
      lbl_role_uk: 'Роль (UA)',
      lbl_role_en: 'Роль (EN)',
      lbl_creds_uk: 'Фах / регалії (UA, необов\'язково)',
      lbl_creds_en: 'Фах / регалії (EN, необов\'язково)',
      lbl_date_uk: 'Дата (UA)',
      lbl_date_en: 'Дата (EN)',
      lbl_att_uk: 'Учасники / охоплення (UA)',
      lbl_att_en: 'Учасники / охоплення (EN)',
      lbl_hours_uk: 'Графік / години (UA)',
      lbl_hours_en: 'Графік / години (EN)',
      lbl_q_uk: 'Питання (UA)',
      lbl_q_en: 'Питання (EN)',
      lbl_a_uk: 'Відповідь (UA)',
      lbl_a_en: 'Відповідь (EN)',
      lbl_link_uk: 'Текст посилання (UA)',
      lbl_link_en: 'Текст посилання (EN)',
      lbl_btn1_uk: 'Головна кнопка (UA)',
      lbl_btn1_en: 'Головна кнопка (EN)',
      lbl_btn2_uk: 'Друга кнопка (UA)',
      lbl_btn2_en: 'Друга кнопка (EN)',
      lbl_type_uk: 'Категорія / тип (UA)',
      lbl_type_en: 'Категорія / тип (EN)',
      lbl_status_uk: 'Статус документа (UA)',
      lbl_status_en: 'Статус документа (EN)',
      lbl_email_pub: 'Публічна ел. пошта (UA & EN)',
      lbl_loc_uk: 'Публічна локація (UA)',
      lbl_loc_en: 'Публічна локація (EN)',
      lbl_legal_uk: 'Офіційна назва (UA)',
      lbl_legal_en: 'Офіційна назва (EN)',
      lbl_reg_uk: 'Статус реєстрації (UA)',
      lbl_reg_en: 'Статус реєстрації (EN)',
      lbl_alt_uk: 'Опис фото (UA, необов\'язково)',
      lbl_alt_en: 'Опис фото (EN, необов\'язково)',
      lbl_fb_url: 'Посилання на відео у Facebook (необов\'язково)',
      lbl_fb_aspect: 'Формат відео Facebook',
      opt_landscape: 'Горизонтальне (16:9)',
      opt_portrait: 'Вертикальне (9:16)',
      lbl_author_uk: 'Автор (UA)',
      lbl_author_en: 'Автор (EN)',
      lbl_genre_uk: 'Жанр / рубрика (UA, напр. Поезія)',
      lbl_genre_en: 'Жанр / рубрика (EN, напр. Poetry)',
      lbl_work_text_uk: 'Текст твору або уривок (UA)',
      lbl_work_text_en: 'Текст твору або переклад (EN)',
      lbl_bio_uk: 'Коротка біографія (UA)',
      lbl_bio_en: 'Коротка біографія (EN)',
      lbl_select_photo_first: 'Спершу оберіть файл фото.',
      tab_projects: '16 Проєктів',
      tab_history: 'Наша історія',
      tab_digest: 'Дайджест',
      tab_white_bird: 'Білий Птах',
      help_guides: [
        {
          title: 'Як додати нову подію за 60 секунд (3 кліки)',
          steps: [
            'Натисніть «+ Подія» у верхній панелі редактора або «+ Додати подію» на сторінці Подій.',
            'Заповніть прості поля: Назва (UA/EN), Дата і час, Місце (UA/EN), Короткий опис (UA/EN) і за бажанням фото.',
            'Натисніть «Опублікувати подію». Кнопка календаря (.ics) та обидві мовні версії оновляться миттєво.'
          ]
        },
        {
          title: 'Як перенести минулу подію в архів (2 кліки)',
          steps: [
            'Відкрийте сторінку «Події» з увімкненим режимом редагування.',
            'Під потрібною карткою натисніть кнопку «В архів». Подія переїде до нижнього блоку без видалення.'
          ]
        },
        {
          title: 'Як замінити будь-яке фото з телефону чи ПК',
          steps: [
            'Натисніть кнопку «Замінити фото» прямо на потрібній світлині (або відкрийте «Сторінки і фото» у верхній панелі).',
            'Оберіть файл JPEG/PNG/WebP. Система сама стисне фото до <=1600px і <=250 КБ без метаданих та оновить UA і EN версії.'
          ]
        },
        {
          title: 'Як скасувати помилкову зміну в 1 клік',
          steps: [
            'Після кожного збереження внизу з\'являється зелена смуга з кнопкою «Скасувати цю зміну (Відкат)».',
            'Також у меню «Огляд -> Історія змін і відкат» зберігається до 40 попередніх версій.'
          ]
        },
        {
          title: 'Як передати зміни на публікацію для всіх відвідувачів',
          steps: [
            'Усі правки миттєво зберігаються у вашому браузері для обох мов (EN та UA).',
            'Відкрийте «Огляд -> Зберегти JSON-бекап» і передайте файл адміністратору для глобального оновлення сайту.'
          ]
        }
      ]
    },
    en: {
      mode_badge: 'Editor Mode',
      menu_mob: 'Menu ▾',
      nav_overview: 'Overview',
      nav_add_event: '+ Event',
      nav_projects: 'Projects & Digest',
      nav_pages: 'Pages & Photos',
      nav_enquiries: 'Enquiries',
      btn_help: '? Help',
      btn_help_short: '?',
      btn_exit: 'Exit',
      login_title: 'Unlock Site Editor Mode',
      login_lead: 'Enter the admin password to edit events, projects, photographs, and copy right on the site.',
      login_placeholder: 'Admin password',
      login_submit: 'Unlock Editor',
      login_cancel: 'Cancel',
      login_err: 'Incorrect password. Please try again.',
      login_rate: 'Too many attempts. Please wait 30 seconds and try again.',
      btn_save: 'Save changes',
      btn_publish_event: 'Publish Event',
      btn_cancel: 'Cancel',
      btn_close: '✕ Close',
      btn_undo: 'Undo this change',
      btn_copy_ua: 'From UA ->',
      btn_edit: 'Edit',
      btn_edit_text: 'Edit text (UA | EN)',
      btn_edit_section: 'Edit section',
      btn_edit_direct: 'Edit direct details',
      btn_replace_photo: 'Replace photo',
      btn_photo_short: 'Photo',
      btn_open_page: 'Open page ->',
      btn_add_project: '+ Add Project',
      btn_add_event: '+ Add Event',
      btn_add_person: '+ Add Person',
      btn_add_milestone: '+ Add Milestone',
      btn_add_rubric: '+ Add Rubric',
      btn_add_stage: '+ Add Stage',
      btn_add_member: '+ Add Committee Member',
      btn_add_work: '+ Add Literary Work',
      btn_add_role: '+ Add Role',
      btn_add_faq: '+ Add FAQ',
      btn_add_card: '+ Add Card',
      btn_add_fund: '+ Add Fund',
      btn_add_object: '+ Add Object',
      btn_add_policy: '+ Add Policy',
      btn_archive: 'Archive',
      btn_restore: 'Restore',
      btn_home_on: 'On Home ✓',
      btn_home_off: 'Show on Home',
      btn_hide: 'Hide',
      btn_show: 'Show',
      btn_delete: 'Delete',
      confirm_delete: 'Permanently delete this item? Tip: using Hide or Archive is safer.',
      saved_toast: 'Changes saved on EN & UA.',
      undo_toast: 'Previous version restored.',
      guardrail_locked: 'Protected (Charity Guardrail): unlock to edit',
      guardrail_confirm: 'This section contains protected charity or legal wording (Donate, Governance, Trustees, Contact details). Unlock editing for this session?',
      guardrail_unlocked_msg: 'Protected charity sections unlocked for this session.',
      unsaved_confirm: 'You have unsaved changes. Close without saving?',
      overview_title: 'Editor Quick Actions',
      overview_lead: 'Click any highlighted block right on the website, or pick a quick action below. Every change can be undone in 1 click.',
      stat_upcoming: 'Upcoming events',
      stat_projects: 'Active projects',
      stat_enquiries: 'New enquiries',
      stat_revisions: 'Saved snapshots',
      qa_event_t: '+ Add Event in 60 Seconds',
      qa_event_d: 'Publish a gathering, concert, or class with automatic .ics calendar download',
      qa_photo_t: 'Replace Photo',
      qa_photo_d: 'Visual grid of every photo on this page (auto-compressed <=250 KB)',
      qa_page_t: 'Edit Page Copy',
      qa_page_d: 'Edit UA and EN copy side by side on one screen',
      qa_proj_t: 'Projects / History / Digest',
      qa_proj_d: '16 projects, Our History, Digest, and White Bird',
      qa_enq_t: 'Site Enquiries',
      qa_enq_d: 'Messages submitted from the Contact form',
      tools_title: 'Revision History & Backup',
      persistence_note: 'Edits save immediately in this browser across both EN and UA. To publish updates globally for all visitors, export a JSON Backup and send it to your site administrator.',
      btn_revisions: 'Revision History & Undo',
      btn_export: 'Export JSON Backup',
      btn_import: 'Import JSON Backup',
      danger_title: 'Reset local edits',
      danger_desc: 'Discard all unsynced browser edits and restore the original published site.',
      btn_reset: 'Reset to Original',
      reset_confirm: 'Discard all local edits and restore the original published website?',
      export_done: 'JSON backup downloaded.',
      import_done: 'JSON backup imported and applied.',
      import_err: 'Invalid JSON backup file.',
      select_page_lbl: 'Choose page to edit',
      enq_all: 'All',
      enq_new: 'New',
      enq_progress: 'In Progress',
      enq_closed: 'Done',
      enq_mark_done: 'Mark Handled',
      enq_mark_prog: 'In Progress',
      enq_empty: 'No enquiries match this filter yet. Messages submitted on the Contact page will appear here.',
      no_revs: 'No saved snapshots yet.',
      help_title: '60-Second Editor Help',
      help_search: 'Search help (e.g. photo, event, undo, archive, backup)...',
      tip_photo: 'Upload phone photos directly (8-12 MB): automatically resized to <=1600px and <=250 KB with EXIF stripped across both EN and UA.',
      tip_ics: 'Automatically powers the "Add to Calendar (.ics)" button and Google Calendar link.',
      fw_cohesion: 'Blocked by UK Charity Commission rule: replace forbidden wording with "community development".',
      fw_opsec: 'Blocked by privacy guard: do not publish personal phone numbers, residential postcodes, or bank sort codes. Use only ukrhamcentre@gmail.com and Cambridge, United Kingdom.',
      // Form Field Labels (100% English)
      lbl_title_uk: 'Title (UA)',
      lbl_title_en: 'Title (EN)',
      lbl_start_dt: 'Start date & time',
      lbl_end_dt: 'End time (optional)',
      lbl_venue_uk: 'Venue (UA)',
      lbl_venue_en: 'Venue (EN)',
      ph_venue_uk: 'Центральна бібліотека Кембриджа',
      ph_venue_en: 'Cambridge Central Library',
      lbl_summary_uk: 'Short summary (UA)',
      lbl_summary_en: 'Short summary (EN)',
      lbl_photo_opt: 'Photo (optional)',
      lbl_portrait_opt: 'Portrait photo (optional)',
      lbl_period_uk: 'Period / location (UA)',
      lbl_period_en: 'Period / location (EN)',
      ph_period_uk: '2026 - дотепер',
      ph_period_en: '2026 - present',
      lbl_short_uk: 'Home card summary (UA)',
      lbl_short_en: 'Home card summary (EN)',
      lbl_body_uk: 'Full description (UA)',
      lbl_body_en: 'Full description (EN)',
      lbl_bullets_uk: 'Bullet list (1 per line, UA)',
      lbl_bullets_en: 'Bullet list (1 per line, EN)',
      lbl_paragraphs_uk: 'Body paragraphs (blank line between paragraphs, UA)',
      lbl_paragraphs_en: 'Body paragraphs (blank line between paragraphs, EN)',
      lbl_name_uk: 'Name (UA)',
      lbl_name_en: 'Name (EN)',
      lbl_role_uk: 'Role (UA)',
      lbl_role_en: 'Role (EN)',
      lbl_creds_uk: 'Credentials (UA, optional)',
      lbl_creds_en: 'Credentials (EN, optional)',
      lbl_date_uk: 'Date (UA)',
      lbl_date_en: 'Date (EN)',
      lbl_att_uk: 'Participants / reach (UA)',
      lbl_att_en: 'Participants / reach (EN)',
      lbl_hours_uk: 'Commitment / hours (UA)',
      lbl_hours_en: 'Commitment / hours (EN)',
      lbl_q_uk: 'Question (UA)',
      lbl_q_en: 'Question (EN)',
      lbl_a_uk: 'Answer (UA)',
      lbl_a_en: 'Answer (EN)',
      lbl_link_uk: 'Link label (UA)',
      lbl_link_en: 'Link label (EN)',
      lbl_btn1_uk: 'Primary button (UA)',
      lbl_btn1_en: 'Primary button (EN)',
      lbl_btn2_uk: 'Secondary button (UA)',
      lbl_btn2_en: 'Secondary button (EN)',
      lbl_type_uk: 'Document type (UA)',
      lbl_type_en: 'Document type (EN)',
      lbl_status_uk: 'Status note (UA)',
      lbl_status_en: 'Status note (EN)',
      lbl_email_pub: 'Public email (UA & EN)',
      lbl_loc_uk: 'Public area served (UA)',
      lbl_loc_en: 'Public area served (EN)',
      lbl_legal_uk: 'Official legal name (UA)',
      lbl_legal_en: 'Official legal name (EN)',
      lbl_reg_uk: 'Registration status (UA)',
      lbl_reg_en: 'Registration status (EN)',
      lbl_alt_uk: 'Photo alt text (UA, optional)',
      lbl_alt_en: 'Photo alt text (EN, optional)',
      lbl_fb_url: 'Facebook video link (optional)',
      lbl_fb_aspect: 'Facebook video format',
      opt_landscape: 'Landscape (16:9)',
      opt_portrait: 'Portrait (9:16)',
      lbl_author_uk: 'Author (UA)',
      lbl_author_en: 'Author (EN)',
      lbl_genre_uk: 'Genre (UA, e.g. Поезія)',
      lbl_genre_en: 'Genre (EN, e.g. Poetry)',
      lbl_work_text_uk: 'Literary work / excerpt (UA)',
      lbl_work_text_en: 'Literary work / translation (EN)',
      lbl_bio_uk: 'Short bio (UA)',
      lbl_bio_en: 'Short bio (EN)',
      lbl_select_photo_first: 'Please choose a photo file first.',
      tab_projects: '16 Projects',
      tab_history: 'Our History',
      tab_digest: 'Digest',
      tab_white_bird: 'White Bird',
      help_guides: [
        {
          title: 'How to add an event in 60 seconds (3 clicks)',
          steps: [
            'Click "+ Event" in the top Editor Bar or "+ Add Event" on the Events page.',
            'Fill in the fields: Title (UA/EN), Date & Time, Venue (UA/EN), Short Summary (UA/EN), and an optional photo.',
            'Click "Publish Event". The .ics calendar download button and both EN & UA pages update immediately.'
          ]
        },
        {
          title: 'How to archive a past event (2 clicks)',
          steps: [
            'Visit the Events page with Editor Mode enabled.',
            'Click "Archive" under the finished event card. It moves cleanly to the Archive section without deleting.'
          ]
        },
        {
          title: 'How to replace any photo from phone or desktop',
          steps: [
            'Click "Replace photo" right on any photo (or open "Pages & Photos" in the top bar).',
            'Choose a JPEG/PNG/WebP image. It is compressed automatically to <=1600px and <=250 KB and updated on both EN and UA.'
          ]
        },
        {
          title: 'How to undo a mistake in 1 click',
          steps: [
            'Right after every save, a green bar appears at the bottom with an "Undo this change" button.',
            'You can also restore any of the last 40 snapshots from Overview -> Revision History & Undo.'
          ]
        },
        {
          title: 'How to share or publish edits for all visitors',
          steps: [
            'All changes save immediately in your browser across both EN and UA pages.',
            'Open Overview -> Export JSON Backup and send the file to your site administrator to publish globally.'
          ]
        }
      ]
    }
  };

  function tr(key) {
    var dict = STRINGS[uiLang] || STRINGS.en;
    return dict[key] !== undefined ? dict[key] : key;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function slugify(str, fallback) {
    var s = String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return (s || fallback || 'item').slice(0, 64);
  }

  function linesToArray(str) {
    return String(str || '')
      .split(/\r?\n/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  function paragraphsToArray(str) {
    return String(str || '')
      .split(/\r?\n\s*\r?\n/)
      .map(function (s) { return s.replace(/\r?\n/g, ' ').trim(); })
      .filter(Boolean);
  }

  // Aligned 2-column UA | EN input pair builder (zero vertical drift!)
  function pairRow(opts) {
    var idUk = opts.id + '_uk';
    var idEn = opts.id + '_en';
    var isTa = opts.type === 'textarea';
    var reqUk = opts.required ? ' required' : '';
    var phUk = opts.phUk ? ' placeholder="' + esc(opts.phUk) + '"' : '';
    var phEn = opts.phEn ? ' placeholder="' + esc(opts.phEn) + '"' : '';

    var ctrlUk = isTa
      ? '<textarea id="' + idUk + '" name="' + opts.nameUk + '"' + reqUk + phUk + '>' + esc(opts.valUk || '') + '</textarea>'
      : '<input id="' + idUk + '" name="' + opts.nameUk + '" type="text"' + reqUk + phUk + ' value="' + esc(opts.valUk || '') + '">';
    var ctrlEn = isTa
      ? '<textarea id="' + idEn + '" name="' + opts.nameEn + '"' + phEn + '>' + esc(opts.valEn || '') + '</textarea>'
      : '<input id="' + idEn + '" name="' + opts.nameEn + '" type="text"' + phEn + ' value="' + esc(opts.valEn || '') + '">';

    return (
      '<div class="ham-ed-grid-2">' +
      '<div class="ham-ed-field">' +
      '<div class="ham-ed-field__head"><label for="' + idUk + '">' + esc(opts.lblUk) + '</label></div>' +
      ctrlUk + '</div>' +
      '<div class="ham-ed-field">' +
      '<div class="ham-ed-field__head"><label for="' + idEn + '">' + esc(opts.lblEn) + '</label>' +
      '<button type="button" class="ham-ed-btn ham-ed-btn--copy" data-copy-from="' + idUk + '" data-copy-to="' + idEn + '">' + esc(tr('btn_copy_ua')) + '</button></div>' +
      ctrlEn + '</div></div>'
    );
  }

  // --------------------------------------------------------------------------
  // ContentFirewall
  // --------------------------------------------------------------------------
  var FORBIDDEN_COHESION_RE = new RegExp('(comm' + 'unity|soc' + 'ial)\\s+cohe' + 'sion', 'i');
  var FORBIDDEN_OPSEC_RE = /\+44\s*\(?0?\)?\s*7\d{3}\s*\d{6}|\b07\d{3}\s*\d{6}\b|\bCB1\s*7[A-Z]{2}\b|\b\d{2}-\d{2}-\d{2}\b|\bghp_[A-Za-z0-9]{10,}/i;

  function sanitizeTree(node) {
    if (typeof node === 'string') {
      return node.replace(/[\u2014\u2013]/g, '-');
    }
    if (Array.isArray(node)) return node.map(sanitizeTree);
    if (node && typeof node === 'object') {
      var out = {};
      Object.keys(node).forEach(function (k) { out[k] = sanitizeTree(node[k]); });
      return out;
    }
    return node;
  }

  function validateContent(enObj, ukObj) {
    var blob = JSON.stringify(enObj) + '\n' + JSON.stringify(ukObj);
    if (FORBIDDEN_COHESION_RE.test(blob)) return tr('fw_cohesion');
    if (FORBIDDEN_OPSEC_RE.test(blob)) return tr('fw_opsec');
    return null;
  }

  // --------------------------------------------------------------------------
  // Client-Side Photo Optimizer (<=1600px, <=250KB, EXIF stripped, no SVG)
  // --------------------------------------------------------------------------
  function optimizeImageFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error(tr('lbl_select_photo_first'))); return; }
      var allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (allowed.indexOf(file.type) === -1) {
        reject(new Error('Only JPEG, PNG, or WebP photos are allowed (SVG is blocked for security).'));
        return;
      }
      if (file.size > 18 * 1024 * 1024) {
        reject(new Error('Please choose a photo under 18 MB.'));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read the selected photo.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Could not decode this image file.')); };
        img.onload = function () {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var maxDim = 1600;
          if (Math.max(w, h) > maxDim) {
            var scale = maxDim / Math.max(w, h);
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          var qualities = [0.86, 0.78, 0.7, 0.62, 0.54, 0.46];
          var dataUrl = '';
          for (var i = 0; i < qualities.length; i++) {
            dataUrl = canvas.toDataURL('image/jpeg', qualities[i]);
            if (Math.round((dataUrl.length - 23) * 0.75) <= 250 * 1024) break;
          }
          resolve({ dataUrl: dataUrl, width: w, height: h, sizeKb: Math.round(((dataUrl.length - 23) * 0.75) / 1024) });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // --------------------------------------------------------------------------
  // State Loading, Saving & 1-Click Undo Revisions
  // --------------------------------------------------------------------------
  function fetchBaseData() {
    if (baseData) return Promise.resolve(baseData);
    var v = encodeURIComponent(dataVer);
    return Promise.all([
      fetch(rootRel + 'assets/data/en.json?v=' + v).then(function (r) { return r.json(); }),
      fetch(rootRel + 'assets/data/uk.json?v=' + v).then(function (r) { return r.json(); })
    ]).then(function (pair) {
      baseData = { en: pair[0], uk: pair[1] };
      return baseData;
    });
  }

  function ensureStateLoaded() {
    if (storeState) return Promise.resolve(storeState);
    return Promise.all([fetchBaseData(), dbGet('cms_state')]).then(function (res) {
      var seed = res[0];
      var saved = res[1];
      if (saved && saved.en && saved.uk && saved.baseVer === dataVer) {
        storeState = saved;
        storeState.photos = storeState.photos || {};
        storeState.revisions = storeState.revisions || [];
        storeState.enquiries = storeState.enquiries || [];
      } else {
        var keptEnquiries = saved && saved.enquiries ? saved.enquiries : [];
        storeState = {
          baseVer: dataVer,
          en: deepClone(seed.en),
          uk: deepClone(seed.uk),
          photos: {},
          revisions: [],
          enquiries: keptEnquiries,
          updatedAt: new Date().toISOString()
        };
        if (saved && saved.baseVer !== dataVer) {
          try { localStorage.removeItem(HAS_EDITS_KEY); } catch (e) {}
          dbSet('cms_state', storeState).catch(function () {});
        }
      }
      return storeState;
    });
  }

  function resolveImageSrc(filename) {
    if (!filename) return rootRel + 'assets/images/proj-concerts.jpg';
    if (storeState && storeState.photos && storeState.photos[filename]) return storeState.photos[filename];
    if (String(filename).indexOf('data:') === 0) return filename;
    return rootRel + 'assets/images/' + filename;
  }

  function commitChange(mutatorFn, summaryUk, summaryEn) {
    var nextEn = deepClone(storeState.en);
    var nextUk = deepClone(storeState.uk);
    var nextPhotos = deepClone(storeState.photos || {});

    mutatorFn(nextEn, nextUk, nextPhotos);

    nextEn = sanitizeTree(nextEn);
    nextUk = sanitizeTree(nextUk);
    var err = validateContent(nextEn, nextUk);
    if (err) return Promise.resolve({ ok: false, error: err });

    var revId = Date.now();
    var rev = {
      id: revId,
      createdAt: new Date().toISOString(),
      summaryUk: summaryUk,
      summaryEn: summaryEn,
      en: deepClone(storeState.en),
      uk: deepClone(storeState.uk),
      photos: deepClone(storeState.photos || {})
    };
    storeState.baseVer = dataVer;
    storeState.en = nextEn;
    storeState.uk = nextUk;
    storeState.photos = nextPhotos;
    storeState.revisions = [rev].concat(storeState.revisions || []).slice(0, 40);
    storeState.updatedAt = new Date().toISOString();

    try { localStorage.setItem(HAS_EDITS_KEY, '1'); } catch (e) {}

    return dbSet('cms_state', storeState).then(function () {
      renderCurrentPage();
      if (editorActive) {
        mountEditorBar();
        showUndoToast(tr('saved_toast'), revId);
      }
      return { ok: true, revId: revId };
    });
  }

  function restoreRevision(revId) {
    var revs = storeState.revisions || [];
    var target = null;
    for (var i = 0; i < revs.length; i++) {
      if (revs[i].id === revId) { target = revs[i]; break; }
    }
    if (!target) return Promise.resolve(false);

    var snapshotBeforeUndo = {
      id: Date.now(),
      createdAt: new Date().toISOString(),
      summaryUk: 'Стан перед відкатом',
      summaryEn: 'State before undo',
      en: deepClone(storeState.en),
      uk: deepClone(storeState.uk),
      photos: deepClone(storeState.photos || {})
    };

    storeState.en = deepClone(target.en);
    storeState.uk = deepClone(target.uk);
    storeState.photos = deepClone(target.photos || {});
    storeState.revisions = [snapshotBeforeUndo].concat(revs).slice(0, 40);
    storeState.updatedAt = new Date().toISOString();

    return dbSet('cms_state', storeState).then(function () {
      renderCurrentPage();
      if (editorActive) {
        mountEditorBar();
        showUndoToast(tr('undo_toast'), null);
      }
      return true;
    });
  }

  // --------------------------------------------------------------------------
  // Christmas-Safe Container Updater (Preserves Snow & 3D Sleigh Canvases)
  // --------------------------------------------------------------------------
  function setContainerHtml(sectionEl, innerHtml, extraCls) {
    if (!sectionEl) return;
    var cont = null;
    for (var i = 0; i < sectionEl.children.length; i++) {
      if (sectionEl.children[i].classList && sectionEl.children[i].classList.contains('container')) {
        cont = sectionEl.children[i];
        break;
      }
    }
    if (cont) {
      cont.innerHTML = innerHtml;
    } else {
      var div = document.createElement('div');
      div.className = extraCls ? 'container ' + extraCls : 'container';
      div.innerHTML = innerHtml;
      sectionEl.appendChild(div);
    }
  }

  function gcalUrl(ev) {
    return (
      'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent(ev.title || '') +
      '&dates=' + encodeURIComponent((ev.icsStart || '') + '/' + (ev.icsEnd || '')) +
      '&location=' + encodeURIComponent(ev.venue || '') +
      '&details=' + encodeURIComponent(ev.summary || '')
    );
  }

  function chipBtn(label, attrs, cls) {
    return '<button type="button" class="ham-ed-chip ' + (cls || '') + '" ' + attrs + '>' + esc(label) + '</button>';
  }

  function guardrailBar(sectionLabel) {
    if (!editorActive || guardrailUnlocked) return '';
    return (
      '<div class="ham-ed-toolbar">' +
      chipBtn('🔒 ' + tr('guardrail_locked') + (sectionLabel ? ' (' + sectionLabel + ')' : ''), 'data-ed-act="unlock-guardrail"', 'ham-ed-chip--lock') +
      '</div>'
    );
  }

  function renderCurrentPage() {
    if (!storeState || !mainEl) return;
    var d = siteLang === 'uk' ? storeState.uk : storeState.en;

    if (pageKey === 'home') renderHome(d);
    else if (pageKey === 'projects') renderProjects(d);
    else if (pageKey === 'events') renderEvents(d);
    else if (pageKey === 'programmes') renderProgrammes(d);
    else if (pageKey === 'about') renderAbout(d);
    else if (pageKey === 'team') renderTeam(d);
    else if (pageKey === 'history') renderHistory(d);
    else if (pageKey === 'digest') renderDigest(d);
    else if (pageKey === 'white-bird') renderWhiteBird(d);
    else if (pageKey === 'volunteer') renderVolunteer(d);
    else if (pageKey === 'donate') renderDonate(d);
    else if (pageKey === 'governance') renderGovernance(d);
    else if (pageKey === 'contact') renderContact(d);

    applyPhotoOverridesToRemaining();
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }

  function applyPhotoOverridesToRemaining() {
    if (!storeState || !storeState.photos) return;
    var photos = storeState.photos;
    document.querySelectorAll('img').forEach(function (img) {
      var raw = img.getAttribute('data-ham-img') || img.getAttribute('src') || '';
      var parts = raw.split('?')[0].split('/');
      var file = parts[parts.length - 1];
      if (file && photos[file]) {
        img.setAttribute('data-ham-img', file);
        img.src = photos[file];
      }
    });
  }

  // --------------------------------------------------------------------------
  // Page Renderers (All 13 Pages - Full Editable Coverage)
  // --------------------------------------------------------------------------
  function renderPageHero(d, title, lead, breadcrumb, locked, extraHtml) {
    var hero = mainEl.querySelector('[data-ham-region="page-hero"]');
    if (!hero) return;
    var bar = '';
    if (editorActive) {
      bar = locked && !guardrailUnlocked
        ? guardrailBar(breadcrumb)
        : '<div class="ham-ed-toolbar">' + chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="' + esc(pageKey) + '"', 'ham-ed-chip--primary') + '</div>';
    }
    setContainerHtml(
      hero,
      bar +
        '<nav aria-label="' + esc(d.a11y.breadcrumb) + '"><ol class="breadcrumbs">' +
        '<li><a href="../">' + esc(d.breadcrumbsHome) + '</a></li><li aria-hidden="true">/</li><li aria-current="page">' + esc(breadcrumb) + '</li>' +
        '</ol></nav><h1>' + esc(title) + '</h1><p class="band-head__lead">' + esc(lead) + '</p>' + (extraHtml || '')
    );
  }

  function renderHome(d) {
    var hm = d.home;
    var heroCopy = mainEl.querySelector('[data-ham-region="home-hero-copy"]');
    if (heroCopy) {
      if (editorActive) heroCopy.setAttribute('data-ham-editable', '1');
      else heroCopy.removeAttribute('data-ham-editable');
      heroCopy.innerHTML =
        (editorActive ? '<div class="ham-ed-toolbar">' + chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="home"', 'ham-ed-chip--primary') + '</div>' : '') +
        '<div class="eyebrow">' + esc(hm.heroEyebrow) + '</div>' +
        '<h1>' + esc(hm.heroTitle) + '</h1>' +
        '<p class="hero__lead">' + esc(hm.heroLead) + '</p>' +
        '<div class="hero__actions">' +
        '<a class="btn btn--crimson" href="./' + esc(hm.heroPrimary.path) + '">' + esc(hm.heroPrimary.label) + '</a>' +
        '<a class="btn btn--outline hero__secondary-desktop" href="./' + esc(hm.heroSecondary.path) + '">' + esc(hm.heroSecondary.label) + '</a>' +
        '<a class="btn btn--outline-light hero__secondary-mobile" href="./' + esc(hm.heroSecondary.path) + '">' + esc(hm.heroSecondary.label) + '</a>' +
        '</div>';
    }

    var heroMedia = mainEl.querySelector('[data-ham-region="home-hero-media"]');
    if (heroMedia) {
      heroMedia.innerHTML =
        (editorActive ? chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="hero-cambridge-flag.jpg"', 'ham-ed-chip--photo ham-ed-chip--primary') : '') +
        '<img data-ham-img="hero-cambridge-flag.jpg" src="' + esc(resolveImageSrc('hero-cambridge-flag.jpg')) + '" alt="' + esc(hm.heroPhotoAlt) + '" width="1080" height="1080" fetchpriority="high">';
    }

    var pathways = mainEl.querySelector('[data-ham-region="home-pathways"]');
    if (pathways) {
      var pwCards = (hm.welcomeCards || [])
        .map(function (c, i) {
          var tools = editorActive
            ? '<div class="ham-ed-toolbar ham-ed-toolbar--bottom">' + chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-pathway" data-idx="' + i + '"') + '</div>'
            : '';
          return (
            '<article class="pathway-col"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<h3>' + esc(c.title) + '</h3><p>' + esc(c.text) + '</p>' +
            '<a class="inline-link" href="./' + esc(c.path) + '">' + esc(c.linkLabel) + '</a>' + tools + '</article>'
          );
        })
        .join('');
      setContainerHtml(
        pathways,
        (editorActive ? '<div class="ham-ed-toolbar">' + chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="home"') + '</div>' : '') +
          '<div class="band-head"><div class="band-head__copy"><h2>' + esc(hm.welcomeTitle) + '</h2><p class="band-head__lead">' + esc(hm.welcomeLead) + '</p></div></div>' +
          '<div class="pathways-grid">' + pwCards + '</div>'
      );
    }

    var actsSec = mainEl.querySelector('[data-ham-region="home-activities"]');
    if (actsSec) {
      var actsHtml = (d.activities || [])
        .map(function (a, i) {
          if (a.hidden && !editorActive) return '';
          var tools = editorActive
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-activity" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('📷 ' + tr('btn_photo_short'), 'data-ed-act="replace-photo" data-file="' + esc(a.image) + '"') +
              '</div>'
            : '';
          return (
            '<article class="editorial-card' + (a.hidden ? ' ham-ed-hidden-card' : '') + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<div class="editorial-card__media"><img data-ham-img="' + esc(a.image) + '" src="' + esc(resolveImageSrc(a.image)) + '" alt="' + esc(a.imageAlt) + '" width="1200" height="750" loading="lazy"></div>' +
            '<div class="editorial-card__body"><h3>' + esc(a.title) + '</h3><p>' + esc(a.short) + '</p>' +
            '<div class="editorial-card__footer"><a class="inline-link" href="./programmes/#' + esc(a.id) + '">' + esc(hm.activityCardLinkLabel) + '</a></div></div>' +
            tools + '</article>'
          );
        })
        .join('');
      setContainerHtml(
        actsSec,
        (editorActive ? '<div class="ham-ed-toolbar">' + chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="home"') + '</div>' : '') +
          '<div class="band-head"><div class="band-head__copy"><h2>' + esc(hm.activitiesTitle) + '</h2><p class="band-head__lead">' + esc(hm.activitiesLead) + '</p></div>' +
          '<a class="btn btn--outline btn--sm" href="./programmes/">' + esc(hm.activitiesAllLabel) + '</a></div>' +
          '<div class="grid-3">' + actsHtml + '</div>'
      );
    }

    var projSec = mainEl.querySelector('[data-ham-region="home-projects"]');
    if (projSec) {
      var visible = (d.projects || []).filter(function (p) { return !p.hidden; });
      var fids = hm.featuredProjectIds || ['coffeehouse', 'children-of-heroes', 'concerts', 'charity-aid'];
      var featured = [];
      fids.forEach(function (fid) {
        for (var k = 0; k < visible.length; k++) {
          if (visible[k].id === fid) { featured.push(visible[k]); break; }
        }
      });
      if (!featured.length) featured = visible.slice(0, 4);
      var projHtml = featured
        .map(function (p) {
          var idx = (d.projects || []).indexOf(p);
          var tools = editorActive
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-project" data-idx="' + idx + '"', 'ham-ed-chip--primary') +
              chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="' + esc(p.image) + '"') +
              '</div>'
            : '';
          return (
            '<article class="editorial-card editorial-card--dark editorial-card--horiz"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<div class="editorial-card__media"><img data-ham-img="' + esc(p.image) + '" src="' + esc(resolveImageSrc(p.image)) + '" alt="' + esc(p.imageAlt) + '" width="1200" height="750" loading="lazy"></div>' +
            '<div class="editorial-card__body"><div class="editorial-card__meta">' + esc(p.period || '') + '</div><h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p></div>' +
            tools + '</article>'
          );
        })
        .join('');
      setContainerHtml(
        projSec,
        (editorActive
          ? '<div class="ham-ed-toolbar">' +
            chipBtn(tr('btn_add_project'), 'data-ed-act="add-project"', 'ham-ed-chip--primary') +
            chipBtn(tr('nav_projects'), 'data-ed-act="open-drawer" data-drawer="projects"') +
            '</div>'
          : '') +
          '<div class="band-head"><div class="band-head__copy"><h2>' + esc(hm.projectsTitle) + '</h2><p class="band-head__lead">' + esc(hm.projectsLead) + '</p></div>' +
          '<a class="btn btn--outline-light btn--sm" href="./projects/">' + esc(hm.projectsAllLabel) + '</a></div>' +
          '<div class="grid-2">' + projHtml + '</div>'
      );
    }

    var spotSec = mainEl.querySelector('[data-ham-region="home-spotlights"]');
    if (spotSec) {
      var spotHtml = (hm.spotlights || [])
        .map(function (s, i) {
          var tools = editorActive
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-spotlight" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="' + esc(s.image) + '"') +
              '</div>'
            : '';
          return (
            '<article class="editorial-card"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<div class="editorial-card__media"><img data-ham-img="' + esc(s.image) + '" src="' + esc(resolveImageSrc(s.image)) + '" alt="' + esc(s.imageAlt) + '" width="1200" height="750" loading="lazy"></div>' +
            '<div class="editorial-card__body"><h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p>' +
            '<div class="editorial-card__footer"><a class="inline-link" href="./' + esc(s.path) + '">' + esc(s.linkLabel) + '</a></div></div>' +
            tools + '</article>'
          );
        })
        .join('');

      var homeEvents = ((d.eventsPage && d.eventsPage.events) || [])
        .map(function (ev, idx) {
          if (ev.hidden || !ev.showOnHome || ev.section === 'archive') return '';
          var tools = editorActive
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-event" data-idx="' + idx + '"', 'ham-ed-chip--primary') +
              chipBtn(tr('btn_home_on'), 'data-ed-act="event-op" data-op="toggle_home" data-idx="' + idx + '"') +
              '</div>'
            : '';
          return (
            '<article class="editorial-card"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<div class="editorial-card__media"><img data-ham-img="' + esc(ev.image) + '" src="' + esc(resolveImageSrc(ev.image)) + '" alt="' + esc(ev.imageAlt) + '" width="1200" height="750" loading="lazy"></div>' +
            '<div class="editorial-card__body"><div class="editorial-card__meta">' + esc(ev.dateLabel || '') + '</div><h3>' + esc(ev.title) + '</h3><p>' + esc(ev.summary) + '</p>' +
            '<div class="editorial-card__footer"><a class="inline-link" href="./events/#' + esc(ev.slug) + '">' + esc(hm.heroSecondary.label) + '</a></div></div>' +
            tools + '</article>'
          );
        })
        .join('');

      setContainerHtml(
        spotSec,
        (editorActive ? '<div class="ham-ed-toolbar">' + chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="home"') + '</div>' : '') +
          '<div class="band-head"><div class="band-head__copy"><h2>' + esc(hm.spotlightTitle) + '</h2><p class="band-head__lead">' + esc(hm.spotlightLead) + '</p></div></div>' +
          '<div class="grid-2">' + spotHtml + homeEvents + '</div>'
      );
    }
  }

  function renderProjects(d) {
    var pp = d.projectsPage;
    renderPageHero(d, pp.title, pp.lead, pp.breadcrumb, false);

    var sec = mainEl.querySelector('[data-ham-region="projects-grid"]');
    if (!sec) return;
    var cards = (d.projects || [])
      .map(function (p, i) {
        if (p.hidden && !editorActive) return '';
        var periodHtml = p.period && String(p.period).trim() ? '<div class="editorial-card__meta">' + esc(p.period) + '</div>' : '';
        var tools = editorActive
          ? '<div class="ham-ed-toolbar--card">' +
            (p.hidden ? '<span class="ham-ed-status-tag">' + esc(tr('btn_hide')) + '</span>' : '') +
            chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-project" data-idx="' + i + '"', 'ham-ed-chip--primary') +
            chipBtn('📷', 'data-ed-act="replace-photo" data-file="' + esc(p.image) + '" title="' + esc(tr('btn_replace_photo')) + '"') +
            chipBtn('↑', 'data-ed-act="list-op" data-col="projects" data-op="up" data-idx="' + i + '"') +
            chipBtn('↓', 'data-ed-act="list-op" data-col="projects" data-op="down" data-idx="' + i + '"') +
            chipBtn(p.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="projects" data-op="toggle_hide" data-idx="' + i + '"') +
            chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="projects" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
            '</div>'
          : '';
        return (
          '<article class="editorial-card' + (p.hidden ? ' ham-ed-hidden-card' : '') + '" id="' + esc(p.id) + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
          '<div class="editorial-card__media"><img data-ham-img="' + esc(p.image) + '" src="' + esc(resolveImageSrc(p.image)) + '" alt="' + esc(p.imageAlt) + '" width="1200" height="750" loading="lazy"></div>' +
          '<div class="editorial-card__body">' + periodHtml + '<h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p></div>' +
          tools + '</article>'
        );
      })
      .join('');

    var topTools = editorActive
      ? '<div class="ham-ed-toolbar">' + chipBtn(tr('btn_add_project'), 'data-ed-act="add-project"', 'ham-ed-chip--primary') + '</div>'
      : '';
    setContainerHtml(sec, topTools + '<div class="grid-3">' + cards + '</div>');
  }

  function renderEvents(d) {
    var ep = d.eventsPage;
    renderPageHero(d, ep.title, ep.lead, ep.breadcrumb, false);

    function buildCard(ev, idx, isArchive) {
      if (ev.hidden && !editorActive) return '';
      var actions = '';
      if (!isArchive && ev.icsStart) {
        actions =
          '<div class="editorial-card__footer"><div class="btn-group">' +
          '<button type="button" class="btn btn--ink btn--sm" data-ics-download' +
          ' data-slug="' + esc(ev.slug) + '"' +
          ' data-title="' + esc(ev.title) + '"' +
          ' data-start="' + esc(ev.icsStart) + '"' +
          ' data-end="' + esc(ev.icsEnd || ev.icsStart) + '"' +
          ' data-location="' + esc(ev.venue) + '"' +
          ' data-description="' + esc(ev.summary) + '">' + esc(ep.icsBtn) + '</button>' +
          '<a class="btn btn--outline btn--sm" href="' + esc(gcalUrl(ev)) + '" target="_blank" rel="noopener noreferrer">' + esc(ep.gcalBtn) + '</a>' +
          '<a class="inline-link" href="../contact/">' + esc(ep.inquireBtn) + '</a>' +
          '</div></div>';
      }
      var tools = editorActive
        ? '<div class="ham-ed-toolbar--card">' +
          (ev.hidden ? '<span class="ham-ed-status-tag">' + esc(tr('btn_hide')) + '</span>' : '') +
          chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-event" data-idx="' + idx + '"', 'ham-ed-chip--primary') +
          chipBtn('📷', 'data-ed-act="replace-photo" data-file="' + esc(ev.image) + '" title="' + esc(tr('btn_replace_photo')) + '"') +
          chipBtn('↑', 'data-ed-act="event-op" data-op="up" data-idx="' + idx + '"') +
          chipBtn('↓', 'data-ed-act="event-op" data-op="down" data-idx="' + idx + '"') +
          (!isArchive
            ? chipBtn(ev.showOnHome ? tr('btn_home_on') : tr('btn_home_off'), 'data-ed-act="event-op" data-op="toggle_home" data-idx="' + idx + '"') +
              chipBtn(tr('btn_archive'), 'data-ed-act="event-op" data-op="archive" data-idx="' + idx + '"')
            : chipBtn(tr('btn_restore'), 'data-ed-act="event-op" data-op="unarchive" data-idx="' + idx + '"')) +
          chipBtn(ev.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="event-op" data-op="toggle_hide" data-idx="' + idx + '"') +
          chipBtn(tr('btn_delete'), 'data-ed-act="event-op" data-op="delete" data-idx="' + idx + '"', 'ham-ed-chip--danger') +
          '</div>'
        : '';
      return (
        '<article class="editorial-card' + (ev.hidden ? ' ham-ed-hidden-card' : '') + '" id="' + esc(ev.slug) + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
        '<div class="editorial-card__media"><img data-ham-img="' + esc(ev.image) + '" src="' + esc(resolveImageSrc(ev.image)) + '" alt="' + esc(ev.imageAlt) + '" width="1200" height="750" loading="lazy"></div>' +
        '<div class="editorial-card__body"><div class="editorial-card__meta">' + esc(ev.dateLabel) + '</div>' +
        '<h3>' + esc(ev.title) + '</h3><p><strong>' + esc(ev.venue) + '</strong></p><p>' + esc(ev.summary) + '</p>' + actions + '</div>' +
        tools + '</article>'
      );
    }

    var upHtml = '';
    var arHtml = '';
    (ep.events || []).forEach(function (ev, i) {
      if (ev.section === 'archive') arHtml += buildCard(ev, i, true);
      else upHtml += buildCard(ev, i, false);
    });

    var upSec = mainEl.querySelector('[data-ham-region="events-upcoming"]');
    if (upSec) {
      setContainerHtml(
        upSec,
        '<div class="callout" id="venues"><div class="callout__body"><h2>' + esc(ep.venueNoticeTitle) + '</h2><p>' + esc(ep.venueNoticeBody) + '</p></div>' +
          (editorActive ? '<div class="callout__actions">' + chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-page" data-page="events"') + '</div>' : '') +
          '</div>' +
          '<div class="band-head band-head--spaced"><div class="band-head__copy"><h2>' + esc(ep.upcomingTitle) + '</h2></div>' +
          (editorActive ? chipBtn(tr('btn_add_event'), 'data-ed-act="add-event"', 'ham-ed-chip--primary') : '') +
          '</div><div class="grid-2">' + upHtml + '</div>'
      );
    }

    var arSec = mainEl.querySelector('[data-ham-region="events-archive"]');
    if (arSec) {
      setContainerHtml(
        arSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(ep.archiveTitle) + '</h2></div></div>' +
          '<div class="grid-2">' + arHtml + '</div>'
      );
    }
  }

  function renderProgrammes(d) {
    var pr = d.programmes;
    renderPageHero(d, pr.title, pr.lead, pr.breadcrumb, false);

    var wrap = mainEl.querySelector('[data-ham-region="programmes-list"]');
    if (wrap) {
      var existingSections = Array.prototype.slice.call(wrap.querySelectorAll(':scope > section.band'));
      var acts = d.activities || [];
      var visIndex = 0;
      if (existingSections.length === acts.length) {
        acts.forEach(function (a, i) {
          var secEl = existingSections[i];
          secEl.id = a.id || ('activity-' + i);
          if (a.hidden && !editorActive) { secEl.hidden = true; return; }
          secEl.hidden = false;
          var surface = visIndex % 2 === 0 ? 'band--white' : 'band--dark';
          var reverse = visIndex % 2 === 1 ? ' split-spread--reverse' : '';
          visIndex++;
          secEl.className = 'band ' + surface + (a.hidden ? ' ham-ed-hidden-card' : '');
          var bullets = (a.bullets || []).map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('');
          var tools = editorActive
            ? '<div class="ham-ed-toolbar">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-activity" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="' + esc(a.image) + '"') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="activities" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="activities" data-op="down" data-idx="' + i + '"') +
              chipBtn(a.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="activities" data-op="toggle_hide" data-idx="' + i + '"') +
              '</div>'
            : '';
          setContainerHtml(
            secEl,
            tools + '<div class="split-spread' + reverse + '">' +
              '<div class="split-spread__media"><img data-ham-img="' + esc(a.image) + '" src="' + esc(resolveImageSrc(a.image)) + '" alt="' + esc(a.imageAlt) + '" width="1200" height="750" loading="lazy"></div>' +
              '<div class="split-spread__copy"><h2>' + esc(a.title) + '</h2><p>' + esc(a.body) + '</p><ul>' + bullets + '</ul></div>' +
              '</div>'
          );
        });
      }
    }

    var ctaSec = mainEl.querySelector('[data-ham-region="programmes-cta"]');
    if (ctaSec) {
      setContainerHtml(
        ctaSec,
        (editorActive ? '<div class="ham-ed-toolbar">' + chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="programmes"') + '</div>' : '') +
          '<div class="band-head"><div class="band-head__copy"><h2>' + esc(pr.transitionTitle) + '</h2><p class="band-head__lead">' + esc(pr.transitionBody) + '</p></div>' +
          '<a class="btn btn--crimson" href="../projects/">' + esc(pr.transitionCta) + '</a></div>'
      );
    }
  }

  function renderAbout(d) {
    var ab = d.about;
    renderPageHero(d, ab.title, ab.lead, ab.breadcrumb, false);

    var who = mainEl.querySelector('[data-ham-region="about-who"]');
    if (who) {
      var ps = (ab.whoBody || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
      var lis = (ab.whoBenefits || []).map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('');
      setContainerHtml(
        who,
        (editorActive ? '<div class="ham-ed-toolbar">' + chipBtn('✎ ' + tr('btn_edit_section'), 'data-ed-act="edit-about-who"', 'ham-ed-chip--primary') + '</div>' : '') +
          '<div class="grid-2-wide"><div><h2>' + esc(ab.whoTitle) + '</h2>' + ps +
          '<div id="mission" class="anchor-block"><h2>' + esc(ab.missionTitle) + '</h2><p>' + esc(ab.missionBody) + '</p></div></div>' +
          '<aside class="accent-panel" id="who-benefits"><h2>' + esc(ab.whoBenefitsTitle) + '</h2><ul>' + lis + '</ul>' +
          '<div class="editorial-card__footer"><a class="btn btn--crimson btn--sm" href="../programmes/">' + esc(ab.whoBenefitsCta) + '</a></div></aside></div>'
      );
    }

    var evSec = mainEl.querySelector('[data-ham-region="about-evidence"]');
    if (evSec) {
      var evCards = (ab.evidenceCards || [])
        .map(function (c, i) {
          if (c.hidden && !editorActive) return '';
          var tools = editorActive
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-simple" data-col="about_evidence" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="about_evidence" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="about_evidence" data-op="down" data-idx="' + i + '"') +
              chipBtn(c.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="about_evidence" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="about_evidence" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<article class="editorial-card editorial-card--dark' + (c.hidden ? ' ham-ed-hidden-card' : '') + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<div class="editorial-card__body"><h3>' + esc(c.title) + '</h3><p>' + esc(c.text) + '</p></div>' + tools + '</article>'
          );
        })
        .join('');
      setContainerHtml(
        evSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(ab.evidenceTitle) + '</h2><p class="band-head__lead">' + esc(ab.evidenceLead) + '</p></div>' +
          (editorActive ? chipBtn(tr('btn_add_card'), 'data-ed-act="add-simple" data-col="about_evidence"', 'ham-ed-chip--primary') : '') +
          '</div><div class="grid-2">' + evCards + '</div>'
      );
    }

    var gal = mainEl.querySelector('[data-ham-region="about-gallery"]');
    if (gal) {
      setContainerHtml(
        gal,
        (editorActive
          ? '<div class="ham-ed-toolbar">' +
            chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="community-vyshyvankas.jpg"', 'ham-ed-chip--primary') +
            chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="about"') +
            '</div>'
          : '') +
          '<div class="band-head"><div class="band-head__copy"><h2>' + esc(ab.galleryTitle) + '</h2></div></div>' +
          '<figure class="gallery-figure"><img data-ham-img="community-vyshyvankas.jpg" src="' + esc(resolveImageSrc('community-vyshyvankas.jpg')) + '" alt="' + esc(ab.galleryAlt) + '" width="1400" height="497" loading="lazy">' +
          '<figcaption>' + esc(ab.galleryCaption) + '</figcaption></figure>'
      );
    }
  }

  function renderTeam(d) {
    var tm = d.team;
    renderPageHero(d, tm.title, tm.lead, tm.breadcrumb, false);

    function teamCardsHtml(people, group, dark, editable) {
      var cls = dark ? 'team-card team-card--dark' : 'team-card';
      return (people || [])
        .map(function (p, i) {
          if (p.hidden && !editorActive) return '';
          var photo = p.image
            ? '<div class="team-card__photo"><img data-ham-img="' + esc(p.image) + '" src="' + esc(resolveImageSrc(p.image)) + '" alt="' + esc(p.imageAlt || p.name) + '" width="400" height="400" loading="lazy"></div>'
            : '';
          var creds = p.credentials ? '<p class="team-card__creds">' + esc(p.credentials) + '</p>' : '';
          var tools = editable
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-team" data-group="' + group + '" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('📷', 'data-ed-act="team-photo" data-group="' + group + '" data-idx="' + i + '" title="' + esc(tr('btn_replace_photo')) + '"') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="' + group + '" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="' + group + '" data-op="down" data-idx="' + i + '"') +
              chipBtn(p.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="' + group + '" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="' + group + '" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<article class="' + cls + (p.hidden ? ' ham-ed-hidden-card' : '') + '"' + (editable ? ' data-ham-editable="1"' : '') + '>' +
            photo + '<div class="team-card__body"><h3>' + esc(p.name) + '</h3><p class="team-card__role">' + esc(p.role) + '</p>' + creds + '</div>' +
            tools + '</article>'
          );
        })
        .join('');
    }

    var trSec = mainEl.querySelector('[data-ham-region="team-trustees"]');
    if (trSec) {
      var canEditTr = editorActive && guardrailUnlocked;
      setContainerHtml(
        trSec,
        (editorActive && !guardrailUnlocked
          ? guardrailBar(tm.trusteesTitle)
          : canEditTr
            ? '<div class="ham-ed-toolbar">' + chipBtn(tr('btn_add_person') + ' (Trustees)', 'data-ed-act="add-team" data-group="trustees"', 'ham-ed-chip--primary') + '</div>'
            : '') +
          '<div class="band-head"><div class="band-head__copy"><h2>' + esc(tm.trusteesTitle) + '</h2><p class="band-head__lead">' + esc(tm.trusteesLead) + '</p></div></div>' +
          '<div class="grid-3">' + teamCardsHtml(tm.trustees, 'trustees', false, canEditTr) + '</div>'
      );
    }

    var kpSec = mainEl.querySelector('[data-ham-region="team-key-people"]');
    if (kpSec) {
      setContainerHtml(
        kpSec,
        (editorActive ? '<div class="ham-ed-toolbar">' + chipBtn(tr('btn_add_person'), 'data-ed-act="add-team" data-group="keyPeople"', 'ham-ed-chip--primary') + '</div>' : '') +
          '<div class="band-head"><div class="band-head__copy"><h2>' + esc(tm.keyPeopleTitle) + '</h2><p class="band-head__lead">' + esc(tm.keyPeopleLead) + '</p></div></div>' +
          '<div class="grid-3">' + teamCardsHtml(tm.keyPeople, 'keyPeople', true, editorActive) + '</div>'
      );
    }

    var ctaSec = mainEl.querySelector('[data-ham-region="team-cta"]');
    if (ctaSec) {
      setContainerHtml(
        ctaSec,
        '<div class="callout"><div class="callout__body"><h2>' + esc(tm.ctaTitle) + '</h2><p>' + esc(tm.ctaText) + '</p></div>' +
          '<div class="callout__actions"><div class="btn-group">' +
          '<a class="btn btn--crimson btn--sm" href="../volunteer/">' + esc(tm.ctaPrimary) + '</a>' +
          '<a class="btn btn--outline btn--sm" href="../contact/">' + esc(tm.ctaSecondary) + '</a>' +
          (editorActive ? chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-team-cta"') : '') +
          '</div></div></div>'
      );
    }
  }

  function renderHistory(d) {
    var hs = d.history;
    var hero = mainEl.querySelector('[data-ham-region="page-hero"]');
    if (hero) {
      var bar = editorActive
        ? '<div class="ham-ed-toolbar">' +
          chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="history"', 'ham-ed-chip--primary') +
          (hs.coverImage ? chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="' + esc(hs.coverImage) + '"') : '') +
          '</div>'
        : '';
      var coverHtml = hs.coverImage
        ? '<figure class="page-hero__media"><img data-ham-img="' + esc(hs.coverImage) + '" src="' + esc(resolveImageSrc(hs.coverImage)) + '" alt="' + esc(hs.coverAlt || '') + '" width="611" height="365" fetchpriority="high"></figure>'
        : '';
      setContainerHtml(
        hero,
        bar + '<div class="page-hero__split"><div class="page-hero__copy">' +
          '<nav aria-label="' + esc(d.a11y.breadcrumb) + '"><ol class="breadcrumbs"><li><a href="../">' + esc(d.breadcrumbsHome) + '</a></li><li aria-hidden="true">/</li><li aria-current="page">' + esc(hs.breadcrumb) + '</li></ol></nav>' +
          '<h1>' + esc(hs.title) + '</h1><p class="band-head__lead">' + esc(hs.lead) + '</p></div>' + coverHtml + '</div>'
      );
    }

    var msSec = mainEl.querySelector('[data-ham-region="history-milestones"]');
    if (msSec) {
      var labels = hs.metaLabels || { date: 'Date', venue: 'Location', attendance: 'Reach' };
      var vUi = hs.videoUi || { playBtn: 'Play Facebook Video', openLink: 'Open on Facebook', privacyNote: 'Clicking Play loads the embedded video player from Facebook.' };
      var visCount = 0;
      var entriesHtml = (hs.entries || [])
        .map(function (entry, i) {
          if (entry.hidden && !editorActive) return '';
          visCount++;
          var layoutCls = entry.mediaLayout ? ' history-media--' + esc(entry.mediaLayout) : '';
          var mediaHtml = (entry.media || [])
            .map(function (m) {
              var cap = m.caption ? '<figcaption>' + esc(m.caption) + '</figcaption>' : '';
              if (m.type === 'video') {
                return (
                  '<figure class="history-figure history-figure--video"><div class="history-video-frame">' +
                  '<video class="history-video" controls playsinline preload="metadata" poster="' + esc(resolveImageSrc(m.poster)) + '" width="' + esc(m.width || 832) + '" height="' + esc(m.height || 464) + '">' +
                  '<source src="' + rootRel + 'assets/videos/' + esc(m.src) + '" type="video/mp4"></video></div>' + cap + '</figure>'
                );
              }
              if (m.type === 'fb-video') {
                var asp = m.aspect === 'landscape' ? 'landscape' : 'portrait';
                var pImg = m.poster
                  ? '<img class="history-fb-card__poster" data-ham-img="' + esc(m.poster) + '" src="' + esc(resolveImageSrc(m.poster)) + '" alt="' + esc(m.posterAlt || entry.title) + '" width="1200" height="750" loading="lazy">'
                  : '';
                var openHref = m.shareUrl || m.url || '#';
                return (
                  '<figure class="history-figure history-figure--fb">' +
                  '<div class="history-video-frame history-fb-frame history-fb-frame--' + asp + '" data-fb-embed data-fb-url="' + esc(m.url) + '" data-fb-aspect="' + asp + '" data-fb-title="' + esc(entry.title) + '">' +
                  '<div class="history-fb-card">' + pImg +
                  '<div class="history-fb-card__scrim" aria-hidden="true"></div>' +
                  '<div class="history-fb-card__overlay">' +
                  '<button type="button" class="btn btn--crimson history-fb-card__play" data-fb-play><span class="history-fb-card__tri" aria-hidden="true">&#9654;</span><span>' + esc(vUi.playBtn) + '</span></button>' +
                  '<span class="history-fb-card__note">' + esc(vUi.privacyNote) + '</span>' +
                  '</div></div></div>' +
                  '<div class="history-fb-bar"><a class="inline-link" href="' + esc(openHref) + '" target="_blank" rel="noopener noreferrer">' + esc(vUi.openLink) + ' &rarr;</a></div>' +
                  cap + '</figure>'
                );
              }
              return (
                '<figure class="history-figure history-figure--image"><div class="history-image-frame">' +
                '<img data-ham-img="' + esc(m.src) + '" src="' + esc(resolveImageSrc(m.src)) + '" alt="' + esc(m.alt || entry.title) + '" width="' + esc(m.width || 1200) + '" height="' + esc(m.height || 750) + '" loading="lazy"></div>' + cap + '</figure>'
              );
            })
            .join('');
          var sumPs = String(entry.summary || '')
            .split(/\n\n+/)
            .map(function (p) { return p.trim(); })
            .filter(Boolean)
            .map(function (p) { return '<p>' + esc(p) + '</p>'; })
            .join('');
          var tools = editorActive
            ? '<div class="ham-ed-toolbar">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-history" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="history" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="history" data-op="down" data-idx="' + i + '"') +
              chipBtn(entry.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="history" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="history" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<article class="history-entry' + (entry.hidden ? ' ham-ed-hidden-card' : '') + '" id="' + esc(entry.id) + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            tools +
            '<div class="history-entry__head"><span class="history-entry__index" aria-hidden="true">' + pad2(visCount) + '</span>' +
            '<div class="history-entry__title-wrap"><h3>' + esc(entry.title) + '</h3>' +
            '<dl class="history-meta">' +
            '<div class="history-meta__item"><dt>' + esc(labels.date) + '</dt><dd>' + esc(entry.date) + '</dd></div>' +
            '<div class="history-meta__item"><dt>' + esc(labels.venue) + '</dt><dd>' + esc(entry.venue) + '</dd></div>' +
            '<div class="history-meta__item"><dt>' + esc(labels.attendance) + '</dt><dd>' + esc(entry.attendance) + '</dd></div>' +
            '</dl></div></div>' +
            '<div class="history-entry__summary">' + sumPs + '</div>' +
            (mediaHtml ? '<div class="history-media' + layoutCls + '">' + mediaHtml + '</div>' : '') +
            '</article>'
          );
        })
        .join('');

      setContainerHtml(
        msSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(hs.entriesTitle) + '</h2><p class="band-head__lead">' + esc(hs.entriesLead) + '</p></div>' +
          (editorActive ? chipBtn(tr('btn_add_milestone'), 'data-ed-act="add-history"', 'ham-ed-chip--primary') : '') +
          '</div><div class="history-list">' + entriesHtml + '</div>'
      );
    }

    var noteSec = mainEl.querySelector('[data-ham-region="history-note"]');
    if (noteSec) {
      setContainerHtml(
        noteSec,
        '<div class="callout"><div class="callout__body"><h2>' + esc(hs.archiveNoteTitle) + '</h2><p>' + esc(hs.archiveNoteBody) + '</p></div>' +
          '<div class="callout__actions"><div class="btn-group">' +
          '<a class="btn btn--crimson btn--sm" href="../governance/">' + esc(hs.archiveCtaPrimary) + '</a>' +
          '<a class="btn btn--outline btn--sm" href="../projects/">' + esc(hs.archiveCtaSecondary) + '</a>' +
          (editorActive ? chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-page" data-page="history"') : '') +
          '</div></div></div>'
      );
    }
  }

  function renderDigest(d) {
    var dg = d.digest;
    renderPageHero(d, dg.title, dg.lead, dg.breadcrumb, false, '<div class="masthead-bar"><strong>' + esc(dg.editorsLabel) + ':</strong> ' + esc(dg.editorsText) + '</div>');

    var wel = mainEl.querySelector('[data-ham-region="digest-welcome"]');
    if (wel) {
      var ps = (dg.welcomeBody || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
      setContainerHtml(
        wel,
        (editorActive
          ? '<div class="ham-ed-toolbar">' +
            chipBtn('✎ ' + tr('btn_edit_section'), 'data-ed-act="edit-digest-welcome"', 'ham-ed-chip--primary') +
            chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="digest-infoham.jpg"') +
            '</div>'
          : '') +
          '<div class="split-spread split-spread--reverse"><div class="split-spread__copy"><h2>' + esc(dg.welcomeTitle) + '</h2>' + ps + '</div>' +
          '<div class="split-spread__media"><img data-ham-img="digest-infoham.jpg" src="' + esc(resolveImageSrc('digest-infoham.jpg')) + '" alt="' + esc(dg.imageAlt) + '" width="1200" height="750" loading="lazy"></div></div>'
      );
    }

    var rub = mainEl.querySelector('[data-ham-region="digest-rubrics"]');
    if (rub) {
      var cards = (dg.rubrics || [])
        .map(function (r, i) {
          if (r.hidden && !editorActive) return '';
          var tools = editorActive
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-simple" data-col="digest" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="digest" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="digest" data-op="down" data-idx="' + i + '"') +
              chipBtn(r.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="digest" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="digest" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<article class="editorial-card editorial-card--dark' + (r.hidden ? ' ham-ed-hidden-card' : '') + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<div class="editorial-card__body"><h3>' + esc(r.title) + '</h3><p>' + esc(r.text) + '</p></div>' + tools + '</article>'
          );
        })
        .join('');
      setContainerHtml(
        rub,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(dg.rubricsTitle) + '</h2></div>' +
          (editorActive ? chipBtn(tr('btn_add_rubric'), 'data-ed-act="add-simple" data-col="digest"', 'ham-ed-chip--primary') : '') +
          '</div><div class="grid-3">' + cards + '</div>'
      );
    }

    var cta = mainEl.querySelector('[data-ham-region="digest-cta"]');
    if (cta) {
      setContainerHtml(
        cta,
        '<div class="callout"><div class="callout__body"><h2>' + esc(dg.volunteerTitle) + '</h2><p>' + esc(dg.volunteerBody) + '</p></div>' +
          '<div class="callout__actions"><div class="btn-group"><a class="btn btn--crimson" href="../contact/">' + esc(dg.volunteerBtn) + '</a>' +
          (editorActive ? chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-page" data-page="digest"') : '') +
          '</div></div></div>'
      );
    }
  }

  function renderWhiteBird(d) {
    var wb = d.whiteBird;
    renderPageHero(d, wb.title, wb.lead, wb.breadcrumb, false);

    var ov = mainEl.querySelector('[data-ham-region="white-bird-overview"]');
    if (ov) {
      var ps = (wb.overviewBody || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
      setContainerHtml(
        ov,
        (editorActive
          ? '<div class="ham-ed-toolbar">' +
            chipBtn('✎ ' + tr('btn_edit_section'), 'data-ed-act="edit-wb-overview"', 'ham-ed-chip--primary') +
            chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="proj-white-bird.jpg"') +
            '</div>'
          : '') +
          '<div class="split-spread split-spread--reverse"><div class="split-spread__copy"><h2>' + esc(wb.overviewTitle) + '</h2>' + ps + '</div>' +
          '<div class="split-spread__media"><img data-ham-img="proj-white-bird.jpg" src="' + esc(resolveImageSrc('proj-white-bird.jpg')) + '" alt="' + esc(wb.imageAlt) + '" width="1200" height="750" loading="lazy"></div></div>'
      );
    }

    var pil = mainEl.querySelector('[data-ham-region="white-bird-pillars"]');
    if (pil) {
      var num = 0;
      var rows = (wb.pillars || [])
        .map(function (c, i) {
          if (c.hidden && !editorActive) return '';
          num++;
          var tools = editorActive
            ? '<div class="ham-ed-toolbar" style="margin-top:0.5rem;">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-simple" data-col="white_bird" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="white_bird" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="white_bird" data-op="down" data-idx="' + i + '"') +
              chipBtn(c.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="white_bird" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="white_bird" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<div class="ledger-row' + (c.hidden ? ' ham-ed-hidden-card' : '') + '">' +
            '<span class="ledger-row__index">' + pad2(num) + '</span>' +
            '<h3 class="ledger-row__title">' + esc(c.title) + '</h3>' +
            '<div class="ledger-row__desc"><p>' + esc(c.text) + '</p>' + tools + '</div></div>'
          );
        })
        .join('');
      setContainerHtml(
        pil,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(wb.pillarsTitle) + '</h2></div>' +
          (editorActive ? chipBtn(tr('btn_add_stage'), 'data-ed-act="add-simple" data-col="white_bird"', 'ham-ed-chip--primary') : '') +
          '</div><div class="ledger">' + rows + '</div>'
      );
    }

    var com = mainEl.querySelector('[data-ham-region="white-bird-committee"]');
    if (com) {
      var membersHtml = (wb.committeeMembers || [])
        .map(function (p, i) {
          if (p.hidden && !editorActive) return '';
          var photo = p.image
            ? '<div class="team-card__photo"><img data-ham-img="' + esc(p.image) + '" src="' + esc(resolveImageSrc(p.image)) + '" alt="' + esc(p.imageAlt || p.name) + '" width="400" height="400" loading="lazy"></div>'
            : '';
          var creds = p.credentials ? '<p class="team-card__creds">' + esc(p.credentials) + '</p>' : '';
          var tools = editorActive
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-wb-member" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('📷', 'data-ed-act="wb-member-photo" data-idx="' + i + '" title="' + esc(tr('btn_replace_photo')) + '"') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="wb_committee" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="wb_committee" data-op="down" data-idx="' + i + '"') +
              chipBtn(p.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="wb_committee" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="wb_committee" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<article class="team-card' + (p.hidden ? ' ham-ed-hidden-card' : '') + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            photo + '<div class="team-card__body"><h3>' + esc(p.name) + '</h3><p class="team-card__role">' + esc(p.role) + '</p>' + creds + '</div>' + tools + '</article>'
          );
        })
        .join('');
      var noteHtml = wb.committeeNote ? '<p class="wb-committee-note">' + esc(wb.committeeNote) + '</p>' : '';
      setContainerHtml(
        com,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(wb.committeeTitle || '') + '</h2><p class="band-head__lead">' + esc(wb.committeeLead || '') + '</p></div>' +
          (editorActive ? chipBtn(tr('btn_add_member'), 'data-ed-act="add-wb-member"', 'ham-ed-chip--primary') : '') +
          '</div><div class="grid-3">' + membersHtml + '</div>' + noteHtml
      );
    }

    var lib = mainEl.querySelector('[data-ham-region="white-bird-library"]');
    if (lib) {
      var works = wb.works || [];
      var visibleWorks = works.filter(function (w) { return editorActive || !w.hidden; });
      var libInner = '';
      if (!visibleWorks.length) {
        libInner =
          '<div class="wb-empty-panel"><h3>' + esc(wb.libraryEmptyTitle || '') + '</h3><p>' + esc(wb.libraryEmptyBody || '') + '</p></div>';
      } else {
        var workCards = works
          .map(function (w, i) {
            if (w.hidden && !editorActive) return '';
            var meta = [w.author, w.genre].filter(Boolean).join(' | ');
            var wPs = String(w.text || '')
              .split(/\n\n+/)
              .map(function (p) { return p.trim(); })
              .filter(Boolean)
              .map(function (p) { return '<p>' + esc(p) + '</p>'; })
              .join('');
            var tools = editorActive
              ? '<div class="ham-ed-toolbar--card">' +
                chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-wb-work" data-idx="' + i + '"', 'ham-ed-chip--primary') +
                chipBtn('↑', 'data-ed-act="list-op" data-col="wb_works" data-op="up" data-idx="' + i + '"') +
                chipBtn('↓', 'data-ed-act="list-op" data-col="wb_works" data-op="down" data-idx="' + i + '"') +
                chipBtn(w.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="wb_works" data-op="toggle_hide" data-idx="' + i + '"') +
                chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="wb_works" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
                '</div>'
              : '';
            return (
              '<article class="editorial-card editorial-card--dark wb-work-card' + (w.hidden ? ' ham-ed-hidden-card' : '') + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
              '<div class="editorial-card__body">' +
              (meta ? '<div class="editorial-card__meta">' + esc(meta) + '</div>' : '') +
              '<h3>' + esc(w.title) + '</h3><div class="wb-work-card__text">' + wPs + '</div></div>' + tools + '</article>'
            );
          })
          .join('');
        libInner = '<div class="grid-2">' + workCards + '</div>';
      }
      setContainerHtml(
        lib,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(wb.libraryTitle || '') + '</h2><p class="band-head__lead">' + esc(wb.libraryLead || '') + '</p></div>' +
          (editorActive ? chipBtn(tr('btn_add_work'), 'data-ed-act="add-wb-work"', 'ham-ed-chip--primary') : '') +
          '</div>' + libInner
      );
    }

    var cta = mainEl.querySelector('[data-ham-region="white-bird-cta"]');
    if (cta) {
      setContainerHtml(
        cta,
        '<div class="callout"><div class="callout__body"><h2>' + esc(wb.ctaTitle) + '</h2><p>' + esc(wb.ctaText) + '</p></div>' +
          '<div class="callout__actions"><div class="btn-group"><a class="btn btn--crimson" href="../contact/">' + esc(wb.ctaBtn) + '</a>' +
          (editorActive ? chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-page" data-page="white-bird"') : '') +
          '</div></div></div>'
      );
    }
  }

  function renderVolunteer(d) {
    var vl = d.volunteer;
    renderPageHero(d, vl.title, vl.lead, vl.breadcrumb, false);

    var rSec = mainEl.querySelector('[data-ham-region="volunteer-roles"]');
    if (rSec) {
      var rolesHtml = (vl.roles || [])
        .map(function (r, i) {
          if (r.hidden && !editorActive) return '';
          var tools = editorActive
            ? '<div class="ham-ed-toolbar ham-ed-toolbar--bottom">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-role" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="volunteer_roles" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="volunteer_roles" data-op="down" data-idx="' + i + '"') +
              chipBtn(r.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="volunteer_roles" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="volunteer_roles" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<article class="accent-panel' + (r.hidden ? ' ham-ed-hidden-card' : '') + '"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<div class="editorial-card__meta">' + esc(r.hours) + '</div><h3>' + esc(r.title) + '</h3><p>' + esc(r.text) + '</p>' + tools + '</article>'
          );
        })
        .join('');
      setContainerHtml(
        rSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(vl.rolesTitle) + '</h2><p class="band-head__lead">' + esc(vl.rolesLead) + '</p></div>' +
          (editorActive ? chipBtn(tr('btn_add_role'), 'data-ed-act="add-role"', 'ham-ed-chip--primary') : '') +
          '</div><div class="grid-3">' + rolesHtml + '</div>'
      );
    }

    var obSec = mainEl.querySelector('[data-ham-region="volunteer-onboarding"]');
    if (obSec) {
      var stepsHtml = (vl.steps || [])
        .map(function (s, i) {
          var tools = editorActive
            ? '<div class="ham-ed-toolbar ham-ed-toolbar--bottom">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-simple" data-col="volunteer_steps" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="volunteer_steps" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="volunteer_steps" data-op="down" data-idx="' + i + '"') +
              '</div>'
            : '';
          return (
            '<li class="step-card"' + (editorActive ? ' data-ham-editable="1"' : '') + '>' +
            '<span class="step-card__num" aria-hidden="true">' + pad2(i + 1) + '</span>' +
            '<h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p>' + tools + '</li>'
          );
        })
        .join('');
      setContainerHtml(
        obSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(vl.onboardingTitle) + '</h2></div></div>' +
          '<ol class="steps-grid">' + stepsHtml + '</ol>'
      );
    }

    var sup = mainEl.querySelector('[data-ham-region="volunteer-support"]');
    if (sup) {
      setContainerHtml(
        sup,
        (editorActive
          ? '<div class="ham-ed-toolbar">' +
            chipBtn('✎ ' + tr('btn_edit_text'), 'data-ed-act="edit-page" data-page="volunteer"', 'ham-ed-chip--primary') +
            chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="act-volunteers-hall.jpg"') +
            '</div>'
          : '') +
          '<div class="split-spread split-spread--reverse"><div class="split-spread__copy"><h2>' + esc(vl.supportBoxTitle) + '</h2><p>' + esc(vl.supportBoxText) + '</p>' +
          '<div class="btn-group"><a class="btn btn--crimson btn--sm" href="../contact/">' + esc(vl.supportBoxCta) + '</a></div></div>' +
          '<div class="split-spread__media"><img data-ham-img="act-volunteers-hall.jpg" src="' + esc(resolveImageSrc('act-volunteers-hall.jpg')) + '" alt="' + esc(vl.heroImageAlt) + '" width="1200" height="750" loading="lazy"></div></div>'
      );
    }

    var faqSec = mainEl.querySelector('[data-ham-region="volunteer-faq"]');
    if (faqSec) {
      var faqsHtml = (vl.faqs || [])
        .map(function (f, i) {
          if (f.hidden && !editorActive) return '';
          var tools = editorActive
            ? '<div class="ham-ed-toolbar" style="margin-top:0.5rem;">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-faq" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="volunteer_faqs" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="volunteer_faqs" data-op="down" data-idx="' + i + '"') +
              chipBtn(f.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="volunteer_faqs" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="volunteer_faqs" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<details class="faq-item' + (f.hidden ? ' ham-ed-hidden-card' : '') + '"' + (i === 0 ? ' open' : '') + '><summary>' + esc(f.q) + '</summary>' +
            '<div class="faq-item__body"><p>' + esc(f.a) + '</p>' + tools + '</div></details>'
          );
        })
        .join('');
      setContainerHtml(
        faqSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(vl.faqTitle) + '</h2></div>' +
          (editorActive ? chipBtn(tr('btn_add_faq'), 'data-ed-act="add-faq"', 'ham-ed-chip--primary') : '') +
          '</div><div class="faq-list">' + faqsHtml + '</div>',
        'container--narrow'
      );
    }
  }

  function renderDonate(d) {
    var dn = d.donate;
    var canEdit = editorActive && guardrailUnlocked;
    renderPageHero(d, dn.title, dn.lead, dn.breadcrumb, true);

    var mem = mainEl.querySelector('[data-ham-region="donate-membership"]');
    if (mem) {
      var steps = (dn.membershipSteps || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
      setContainerHtml(
        mem,
        (canEdit
          ? '<div class="ham-ed-toolbar">' +
            chipBtn('✎ ' + tr('btn_edit_section'), 'data-ed-act="edit-donate-membership"', 'ham-ed-chip--primary') +
            chipBtn('📷 ' + tr('btn_replace_photo'), 'data-ed-act="replace-photo" data-file="donate-membership.jpg"') +
            '</div>'
          : '') +
          '<div class="split-spread split-spread--reverse"><div class="split-spread__copy"><h2>' + esc(dn.membershipTitle) + '</h2><p>' + esc(dn.membershipBody) + '</p><ul>' + steps + '</ul>' +
          '<div class="btn-group"><a class="btn btn--crimson" href="../contact/">' + esc(dn.membershipBtn) + '</a></div></div>' +
          '<div class="split-spread__media"><img data-ham-img="donate-membership.jpg" src="' + esc(resolveImageSrc('donate-membership.jpg')) + '" alt="' + esc(dn.membershipPhotoAlt) + '" width="1200" height="750" loading="lazy"></div></div>'
      );
    }

    var fundsSec = mainEl.querySelector('[data-ham-region="donate-funds"]');
    if (fundsSec) {
      var fNum = 0;
      var fundsHtml = (dn.funds || [])
        .map(function (f, i) {
          if (f.hidden && !canEdit) return '';
          fNum++;
          var tools = canEdit
            ? '<div class="ham-ed-toolbar" style="margin-top:0.5rem;">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-simple" data-col="donate_funds" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="donate_funds" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="donate_funds" data-op="down" data-idx="' + i + '"') +
              chipBtn(f.hidden ? tr('btn_show') : tr('btn_hide'), 'data-ed-act="list-op" data-col="donate_funds" data-op="toggle_hide" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="donate_funds" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<div class="ledger-row' + (f.hidden ? ' ham-ed-hidden-card' : '') + '">' +
            '<span class="ledger-row__index">' + pad2(fNum) + '</span>' +
            '<h3 class="ledger-row__title">' + esc(f.title) + '</h3>' +
            '<div class="ledger-row__desc"><p>' + esc(f.text) + '</p>' + tools + '</div></div>'
          );
        })
        .join('');
      setContainerHtml(
        fundsSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(dn.fundsTitle) + '</h2><p class="band-head__lead">' + esc(dn.fundsLead) + '</p></div>' +
          (canEdit ? chipBtn(tr('btn_add_fund'), 'data-ed-act="add-simple" data-col="donate_funds"', 'ham-ed-chip--primary') : '') +
          '</div><div class="ledger">' + fundsHtml + '</div>'
      );
    }

    var give = mainEl.querySelector('[data-ham-region="donate-give"]');
    if (give) {
      setContainerHtml(
        give,
        '<div class="callout"><div class="callout__body"><h2>' + esc(dn.howToGiveTitle) + '</h2><p>' + esc(dn.howToGiveBody) + '</p></div>' +
          '<div class="callout__actions"><div class="btn-group"><a class="btn btn--crimson btn--sm" href="../contact/">' + esc(dn.howToGivePrimaryCta) + '</a>' +
          '<a class="btn btn--outline btn--sm" href="mailto:' + esc(d.email) + '">' + esc(d.email) + '</a>' +
          (canEdit ? chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-page" data-page="donate"') : '') +
          '</div></div></div>'
      );
    }
  }

  function renderGovernance(d) {
    var gv = d.governance;
    var canEdit = editorActive && guardrailUnlocked;
    renderPageHero(d, gv.title, gv.lead, gv.breadcrumb, true);

    var st = mainEl.querySelector('[data-ham-region="governance-status"]');
    if (st) {
      var notices = (gv.legalNotices || [])
        .map(function (n, i) {
          var tools = canEdit
            ? '<div class="ham-ed-toolbar ham-ed-toolbar--bottom">' + chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-simple" data-col="gov_notices" data-idx="' + i + '"') + '</div>'
            : '';
          return '<article class="accent-panel"' + (canEdit ? ' data-ham-editable="1"' : '') + '><h3>' + esc(n.title) + '</h3><p>' + esc(n.text) + '</p>' + tools + '</article>';
        })
        .join('');
      setContainerHtml(
        st,
        '<div class="callout"><div class="callout__body"><h2>' + esc(gv.statusTitle) + '</h2><p>' + esc(gv.statusText) + '</p></div>' +
          (canEdit ? '<div class="callout__actions">' + chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-page" data-page="governance"') + '</div>' : '') +
          '</div><div class="grid-3">' + notices + '</div>'
      );
    }

    var objSec = mainEl.querySelector('[data-ham-region="governance-objects"]');
    if (objSec) {
      var oNum = 0;
      var objs = (gv.objectsList || [])
        .map(function (o, i) {
          if (o.hidden && !canEdit) return '';
          oNum++;
          var tools = canEdit
            ? '<div class="ham-ed-toolbar" style="margin-top:0.5rem;">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-simple" data-col="gov_objects" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="gov_objects" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="gov_objects" data-op="down" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="gov_objects" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<div class="ledger-row"><span class="ledger-row__index">' + pad2(oNum) + '</span>' +
            '<h3 class="ledger-row__title">' + esc(o.title) + '</h3>' +
            '<div class="ledger-row__desc"><p>' + esc(o.text) + '</p>' + tools + '</div></div>'
          );
        })
        .join('');
      setContainerHtml(
        objSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(gv.objectsTitle) + '</h2><p class="band-head__lead">' + esc(gv.objectsLead) + '</p></div>' +
          (canEdit ? chipBtn(tr('btn_add_object'), 'data-ed-act="add-simple" data-col="gov_objects"', 'ham-ed-chip--primary') : '') +
          '</div><div class="ledger">' + objs + '</div>'
      );
    }

    var pb = mainEl.querySelector('[data-ham-region="governance-benefit"]');
    if (pb) {
      setContainerHtml(
        pb,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(gv.publicBenefitTitle) + '</h2><p class="band-head__lead">' + esc(gv.publicBenefitBody) + '</p></div></div>' +
          '<div class="btn-group"><a class="btn btn--crimson btn--sm" href="../projects/">' + esc(gv.publicBenefitPrimaryCta) + '</a>' +
          '<a class="btn btn--outline btn--sm" href="../contact/">' + esc(gv.publicBenefitSecondaryCta) + '</a>' +
          (canEdit ? chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-page" data-page="governance"') : '') +
          '</div>',
        'container--narrow'
      );
    }

    var polSec = mainEl.querySelector('[data-ham-region="governance-policies"]');
    if (polSec) {
      var pols = (gv.policies || [])
        .map(function (p, i) {
          if (p.hidden && !canEdit) return '';
          var tools = canEdit
            ? '<div class="ham-ed-toolbar--card">' +
              chipBtn('✎ ' + tr('btn_edit'), 'data-ed-act="edit-policy" data-idx="' + i + '"', 'ham-ed-chip--primary') +
              chipBtn('↑', 'data-ed-act="list-op" data-col="gov_policies" data-op="up" data-idx="' + i + '"') +
              chipBtn('↓', 'data-ed-act="list-op" data-col="gov_policies" data-op="down" data-idx="' + i + '"') +
              chipBtn(tr('btn_delete'), 'data-ed-act="list-op" data-col="gov_policies" data-op="delete" data-idx="' + i + '"', 'ham-ed-chip--danger') +
              '</div>'
            : '';
          return (
            '<article class="editorial-card"' + (canEdit ? ' data-ham-editable="1"' : '') + '>' +
            '<div class="editorial-card__body"><div class="editorial-card__meta">' + esc(p.type) + '</div><h3>' + esc(p.title) + '</h3><p>' + esc(p.status) + '</p></div>' +
            tools + '</article>'
          );
        })
        .join('');
      setContainerHtml(
        polSec,
        '<div class="band-head"><div class="band-head__copy"><h2>' + esc(gv.policiesTitle) + '</h2><p class="band-head__lead">' + esc(gv.policiesLead) + '</p></div>' +
          (canEdit ? chipBtn(tr('btn_add_policy'), 'data-ed-act="add-policy"', 'ham-ed-chip--primary') : '') +
          '</div><div class="grid-3">' + pols + '</div>'
      );
    }
  }

  function renderContact(d) {
    var ct = d.contact;
    var canEdit = editorActive && guardrailUnlocked;
    renderPageHero(d, ct.title, ct.lead, ct.breadcrumb, true);

    var rail = mainEl.querySelector('[data-ham-region="contact-direct"]');
    if (rail) {
      var guidance = (ct.guidanceItems || []).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('');
      var topBar = canEdit
        ? '<div class="ham-ed-toolbar">' + chipBtn('✎ ' + tr('btn_edit_direct'), 'data-ed-act="edit-contact-direct"', 'ham-ed-chip--primary') + '</div>'
        : editorActive
          ? guardrailBar(ct.directTitle)
          : '';
      if (canEdit) rail.setAttribute('data-ham-editable', '1');
      else rail.removeAttribute('data-ham-editable');
      rail.innerHTML =
        topBar +
        '<h2>' + esc(ct.directTitle) + '</h2>' +
        '<div class="contact-meta">' +
        '<div><strong>' + esc(ct.directEmailLabel) + '</strong><p><a href="mailto:' + esc(d.email) + '">' + esc(d.email) + '</a></p></div>' +
        '<div><strong>' + esc(ct.directLocationLabel) + '</strong><p>' + esc(ct.directLocationValue) + '</p></div>' +
        '<div><strong>' + esc(ct.directLegalNameLabel) + '</strong><p>' + esc(ct.directLegalNameValue) + '</p></div>' +
        '<div><strong>' + esc(ct.directStatusLabel) + '</strong><p>' + esc(ct.directStatusValue) + '</p></div>' +
        '</div><h3>' + esc(ct.guidanceTitle) + '</h3><ul>' + guidance + '</ul>';
    }
  }

  // --------------------------------------------------------------------------
  // Page Registry & Page Copy Fields
  // --------------------------------------------------------------------------
  var PAGE_REGISTRY = [
    { key: 'home', uk: 'Головна', en: 'Home', path: '', locked: false, photos: ['hero-cambridge-flag.jpg', 'digest-infoham.jpg', 'proj-white-bird.jpg'] },
    { key: 'about', uk: 'Про нас', en: 'About', path: 'about/', locked: false, photos: ['community-vyshyvankas.jpg'] },
    { key: 'team', uk: 'Наша команда', en: 'Our Team', path: 'team/', locked: false, photos: [] },
    { key: 'history', uk: 'Наша історія', en: 'Our History', path: 'history/', locked: false, photos: ['history-banner.jpg', 'history-london-vyshyvanka-2023.jpg', 'history-edutainment-certificate-2024.jpg'] },
    { key: 'programmes', uk: '6 основних напрямків', en: 'Our Work (6 Activities)', path: 'programmes/', locked: false, photos: ['act-integration.jpg', 'act-volunteers-hall.jpg', 'heritage-rushnyk.jpg', 'proj-mandrivka-inperson.jpg', 'act-festivals-women.jpg', 'act-seniors-it.jpg'] },
    { key: 'projects', uk: 'Проєкти (16)', en: 'Projects (16)', path: 'projects/', locked: false, photos: ['proj-coffeehouse.jpg', 'proj-white-bird.jpg', 'proj-mandrivka-3day.jpg', 'proj-mandrivka-inperson.jpg', 'proj-cinema-uccd.jpg', 'act-seniors-it.jpg', 'proj-digital-art.jpg', 'proj-children-heroes.jpg', 'act-children-art.jpg', 'proj-youth-dance.jpg', 'proj-fine-art.jpg', 'proj-festivals-fairs.jpg', 'proj-concerts.jpg', 'proj-seniors-rhythmic.jpg', 'proj-legal-support.jpg', 'proj-charity-aid.jpg'] },
    { key: 'events', uk: 'Події та архів', en: 'Events & Archive', path: 'events/', locked: false, photos: ['proj-coffeehouse.jpg', 'proj-mandrivka-inperson.jpg', 'proj-white-bird.jpg', 'proj-concerts.jpg', 'proj-mandrivka-3day.jpg', 'act-seniors-it.jpg'] },
    { key: 'digest', uk: 'Дайджест громади', en: 'Community Digest', path: 'digest/', locked: false, photos: ['digest-infoham.jpg'] },
    { key: 'white-bird', uk: 'Білий Птах', en: 'White Bird', path: 'white-bird/', locked: false, photos: ['proj-white-bird.jpg'] },
    { key: 'volunteer', uk: 'Волонтерство', en: 'Volunteer', path: 'volunteer/', locked: false, photos: ['act-volunteers-hall.jpg'] },
    { key: 'donate', uk: 'Підтримка і фонди', en: 'Donate & Membership', path: 'donate/', locked: true, photos: ['donate-membership.jpg'] },
    { key: 'governance', uk: 'Управління і Конституція', en: 'Governance', path: 'governance/', locked: true, photos: [] },
    { key: 'contact', uk: 'Контакти', en: 'Contact', path: 'contact/', locked: true, photos: [] }
  ];

  function getPageFields(key) {
    var map = {
      home: [
        { p: ['home', 'heroEyebrow'], uk: 'Надзаголовок головної', en: 'Hero eyebrow', t: 'text' },
        { p: ['home', 'heroTitle'], uk: 'Головний заголовок (H1)', en: 'Hero headline (H1)', t: 'text' },
        { p: ['home', 'heroLead'], uk: 'Вступний абзац', en: 'Hero introduction', t: 'textarea' },
        { p: ['home', 'welcomeTitle'], uk: 'Заголовок маршрутів', en: 'Pathways heading', t: 'text' },
        { p: ['home', 'welcomeLead'], uk: 'Опис маршрутів', en: 'Pathways intro', t: 'textarea' },
        { p: ['home', 'activitiesTitle'], uk: 'Заголовок 6 напрямків', en: 'Activities heading', t: 'text' },
        { p: ['home', 'activitiesLead'], uk: 'Підзаголовок 6 напрямків', en: 'Activities intro', t: 'textarea' },
        { p: ['home', 'projectsTitle'], uk: 'Заголовок проєктів', en: 'Projects heading', t: 'text' },
        { p: ['home', 'spotlightTitle'], uk: 'Заголовок публікацій', en: 'Publications heading', t: 'text' },
        { p: ['home', 'spotlightLead'], uk: 'Підзаголовок публікацій', en: 'Publications intro', t: 'textarea' }
      ],
      about: [
        { p: ['about', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['about', 'lead'], uk: 'Підзаголовок', en: 'Page lead', t: 'textarea' },
        { p: ['about', 'whoTitle'], uk: 'Заголовок «Хто ми»', en: 'Who We Are heading', t: 'text' },
        { p: ['about', 'missionTitle'], uk: 'Заголовок місії', en: 'Mission heading', t: 'text' },
        { p: ['about', 'missionBody'], uk: 'Текст місії', en: 'Mission body', t: 'textarea' },
        { p: ['about', 'galleryTitle'], uk: 'Заголовок фото громади', en: 'Community photo title', t: 'text' },
        { p: ['about', 'galleryCaption'], uk: 'Підпис під фото громади', en: 'Community photo caption', t: 'textarea' }
      ],
      team: [
        { p: ['team', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['team', 'lead'], uk: 'Вступний опис команди', en: 'Team intro', t: 'textarea' },
        { p: ['team', 'trusteesTitle'], uk: 'Заголовок опікунів', en: 'Trustees heading', t: 'text' },
        { p: ['team', 'keyPeopleTitle'], uk: 'Заголовок ключових учасників', en: 'Key People heading', t: 'text' },
        { p: ['team', 'ctaTitle'], uk: 'Заголовок заклику внизу', en: 'Bottom CTA title', t: 'text' },
        { p: ['team', 'ctaText'], uk: 'Текст заклику внизу', en: 'Bottom CTA body', t: 'textarea' }
      ],
      history: [
        { p: ['history', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['history', 'lead'], uk: 'Опис архіву історії', en: 'History intro', t: 'textarea' },
        { p: ['history', 'entriesTitle'], uk: 'Заголовок хронології', en: 'Milestones heading', t: 'text' },
        { p: ['history', 'archiveNoteTitle'], uk: 'Заголовок примітки архіву', en: 'Ongoing archive title', t: 'text' },
        { p: ['history', 'archiveNoteBody'], uk: 'Примітка про наповнення', en: 'Ongoing archive note', t: 'textarea' }
      ],
      programmes: [
        { p: ['programmes', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['programmes', 'lead'], uk: 'Вступний текст', en: 'Page lead', t: 'textarea' },
        { p: ['programmes', 'transitionTitle'], uk: 'Заголовок заклику внизу', en: 'Bottom CTA heading', t: 'text' },
        { p: ['programmes', 'transitionBody'], uk: 'Текст заклику внизу', en: 'Bottom CTA body', t: 'textarea' }
      ],
      projects: [
        { p: ['projectsPage', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['projectsPage', 'lead'], uk: 'Вступний опис', en: 'Page lead', t: 'textarea' }
      ],
      events: [
        { p: ['eventsPage', 'title'], uk: 'Заголовок афіші', en: 'Events title', t: 'text' },
        { p: ['eventsPage', 'lead'], uk: 'Опис афіші', en: 'Events lead', t: 'textarea' },
        { p: ['eventsPage', 'venueNoticeTitle'], uk: 'Заголовок примітки про локації', en: 'Venue notice title', t: 'text' },
        { p: ['eventsPage', 'venueNoticeBody'], uk: 'Текст примітки про локації', en: 'Venue notice text', t: 'textarea' }
      ],
      digest: [
        { p: ['digest', 'title'], uk: 'Заголовок Дайджесту', en: 'Digest title', t: 'text' },
        { p: ['digest', 'lead'], uk: 'Опис Дайджесту', en: 'Digest lead', t: 'textarea' },
        { p: ['digest', 'editorsText'], uk: 'Склад редакції', en: 'Editorial team', t: 'text' },
        { p: ['digest', 'volunteerTitle'], uk: 'Заголовок заклику до авторів', en: 'Contributors heading', t: 'text' },
        { p: ['digest', 'volunteerBody'], uk: 'Заклик до авторів', en: 'Call for contributors', t: 'textarea' }
      ],
      'white-bird': [
        { p: ['whiteBird', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['whiteBird', 'lead'], uk: 'Вступний опис', en: 'Page lead', t: 'textarea' },
        { p: ['whiteBird', 'committeeTitle'], uk: 'Заголовок Комітету', en: 'Committee heading', t: 'text' },
        { p: ['whiteBird', 'committeeLead'], uk: 'Опис Комітету', en: 'Committee intro', t: 'textarea' },
        { p: ['whiteBird', 'committeeNote'], uk: 'Примітка щодо профілів Комітету', en: 'Committee note', t: 'textarea' },
        { p: ['whiteBird', 'libraryTitle'], uk: 'Заголовок Бібліотеки творів', en: 'Works Library heading', t: 'text' },
        { p: ['whiteBird', 'libraryLead'], uk: 'Опис Бібліотеки творів', en: 'Works Library intro', t: 'textarea' },
        { p: ['whiteBird', 'libraryEmptyTitle'], uk: 'Заголовок статусу підготовки', en: 'Editorial preparation heading', t: 'text' },
        { p: ['whiteBird', 'libraryEmptyBody'], uk: 'Текст статусу підготовки', en: 'Editorial preparation notice', t: 'textarea' },
        { p: ['whiteBird', 'ctaTitle'], uk: 'Заголовок подання творів', en: 'Submission CTA title', t: 'text' },
        { p: ['whiteBird', 'ctaText'], uk: 'Інструкція подання творів', en: 'Submission CTA text', t: 'textarea' }
      ],
      volunteer: [
        { p: ['volunteer', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['volunteer', 'lead'], uk: 'Вступний текст', en: 'Page lead', t: 'textarea' },
        { p: ['volunteer', 'supportBoxTitle'], uk: 'Заголовок підтримки волонтерів', en: 'Volunteer support title', t: 'text' },
        { p: ['volunteer', 'supportBoxText'], uk: 'Текст підтримки волонтерів', en: 'Volunteer support text', t: 'textarea' }
      ],
      donate: [
        { p: ['donate', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['donate', 'lead'], uk: 'Вступний опис', en: 'Page lead', t: 'textarea' },
        { p: ['donate', 'membershipBody'], uk: 'Опис членства', en: 'Membership body', t: 'textarea' },
        { p: ['donate', 'howToGiveTitle'], uk: 'Заголовок внесків', en: 'How to give heading', t: 'text' },
        { p: ['donate', 'howToGiveBody'], uk: 'Інструкція внесків і банківська назва', en: 'How to give & bank notice', t: 'textarea' }
      ],
      governance: [
        { p: ['governance', 'title'], uk: 'Заголовок сторінки', en: 'Page title', t: 'text' },
        { p: ['governance', 'lead'], uk: 'Вступний опис', en: 'Page lead', t: 'textarea' },
        { p: ['governance', 'statusTitle'], uk: 'Заголовок статусу реєстрації', en: 'Registration status heading', t: 'text' },
        { p: ['governance', 'statusText'], uk: 'Статус реєстрації Charity Commission', en: 'Charity Commission status', t: 'textarea' },
        { p: ['governance', 'publicBenefitTitle'], uk: 'Заголовок Public Benefit', en: 'Public Benefit heading', t: 'text' },
        { p: ['governance', 'publicBenefitBody'], uk: 'Заява Public Benefit', en: 'Public Benefit statement', t: 'textarea' }
      ],
      contact: [
        { p: ['contact', 'title'], uk: 'Заголовок контактів', en: 'Contact title', t: 'text' },
        { p: ['contact', 'lead'], uk: 'Вступний текст', en: 'Contact lead', t: 'textarea' },
        { p: ['contact', 'directLocationValue'], uk: 'Публічна локація', en: 'Public area served', t: 'text' },
        { p: ['contact', 'directLegalNameValue'], uk: 'Офіційна назва', en: 'Official legal name', t: 'text' },
        { p: ['contact', 'directStatusValue'], uk: 'Статус реєстрації', en: 'Registration status', t: 'text' }
      ]
    };
    return map[key] || [];
  }

  function getNested(obj, path) {
    var cur = obj;
    for (var i = 0; i < path.length; i++) {
      if (!cur || typeof cur !== 'object') return '';
      cur = cur[path[i]];
    }
    return typeof cur === 'string' ? cur : '';
  }

  function setNested(obj, path, val) {
    var cur = obj;
    for (var i = 0; i < path.length - 1; i++) {
      if (!cur[path[i]] || typeof cur[path[i]] !== 'object') cur[path[i]] = {};
      cur = cur[path[i]];
    }
    cur[path[path.length - 1]] = val;
  }

  // --------------------------------------------------------------------------
  // Top Editor Bar (1 Row on Desktop AND 1 Compact Row on 390px Mobile!)
  // --------------------------------------------------------------------------
  function ensureUiRoot() {
    if (uiRoot) return uiRoot;
    uiRoot = document.createElement('div');
    uiRoot.id = 'ham-editor-root';
    document.body.appendChild(uiRoot);
    return uiRoot;
  }

  function syncTopBarHeight() {
    if (!barEl) return;
    var row = barEl.querySelector('.ham-ed-bar__inner');
    var h = (row ? row.offsetHeight : barEl.offsetHeight) || 50;
    document.documentElement.style.setProperty('--ham-ed-bar-h', h + 'px');
  }

  function countNewEnquiries() {
    if (!storeState || !storeState.enquiries) return 0;
    return storeState.enquiries.filter(function (e) { return e.status === 'new'; }).length;
  }

  function mountEditorBar() {
    ensureUiRoot();
    if (barEl) barEl.remove();
    barEl = document.createElement('div');
    barEl.className = 'ham-ed-bar';
    barEl.setAttribute('role', 'region');
    barEl.setAttribute('aria-label', tr('mode_badge'));

    var newEnq = countNewEnquiries();
    var otherUi = uiLang === 'uk' ? 'en' : 'uk';
    var countPill = newEnq > 0 ? ' <span class="ham-ed-count">' + newEnq + '</span>' : '';

    var navBtns =
      '<button type="button" class="ham-ed-btn" data-ed-act="open-drawer" data-drawer="overview">' + esc(tr('nav_overview')) + '</button>' +
      '<button type="button" class="ham-ed-btn ham-ed-btn--primary" data-ed-act="add-event">' + esc(tr('nav_add_event')) + '</button>' +
      '<button type="button" class="ham-ed-btn" data-ed-act="open-drawer" data-drawer="projects">' + esc(tr('nav_projects')) + '</button>' +
      '<button type="button" class="ham-ed-btn" data-ed-act="open-drawer" data-drawer="pages">' + esc(tr('nav_pages')) + '</button>' +
      '<button type="button" class="ham-ed-btn" data-ed-act="open-drawer" data-drawer="enquiries">' + esc(tr('nav_enquiries')) + countPill + '</button>';

    barEl.innerHTML =
      '<div class="ham-ed-bar__inner">' +
      '<div class="ham-ed-bar__left">' +
      '<span class="ham-ed-badge"><span class="ham-ed-badge__dot" aria-hidden="true"></span><span class="ham-ed-badge__text">' + esc(tr('mode_badge')) + '</span></span>' +
      '<button type="button" class="ham-ed-btn ham-ed-mob-toggle" data-ed-act="toggle-mob-menu" aria-expanded="false">' + esc(tr('menu_mob')) + countPill + '</button>' +
      '<button type="button" class="ham-ed-btn ham-ed-btn--primary ham-ed-mob-toggle" data-ed-act="add-event">' + esc(tr('nav_add_event')) + '</button>' +
      '<nav class="ham-ed-nav" aria-label="Editor navigation">' + navBtns + '</nav>' +
      '</div>' +
      '<div class="ham-ed-bar__right">' +
      '<button type="button" class="ham-ed-btn" data-ed-act="open-drawer" data-drawer="help" aria-label="' + esc(tr('btn_help')) + '">?<span class="ham-ed-hide-sm"> ' + esc(tr('btn_help').replace(/^\?\s*/, '')) + '</span></button>' +
      '<button type="button" class="ham-ed-btn" data-ed-act="switch-ui-lang">' + (otherUi === 'en' ? 'EN' : 'UA') + '</button>' +
      '<button type="button" class="ham-ed-btn" data-ed-act="exit-editor">' + esc(tr('btn_exit')) + '</button>' +
      '</div></div>' +
      '<div class="ham-ed-mob-panel" id="ham-ed-mob-panel">' + navBtns + '</div>';

    uiRoot.appendChild(barEl);
    syncTopBarHeight();
  }

  function closeMobPanel() {
    if (!barEl) return;
    var p = barEl.querySelector('#ham-ed-mob-panel');
    var t = barEl.querySelector('[data-ed-act="toggle-mob-menu"]');
    if (p) p.classList.remove('is-open');
    if (t) t.setAttribute('aria-expanded', 'false');
  }

  function showUndoToast(message, revId) {
    ensureUiRoot();
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'ham-ed-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      uiRoot.appendChild(toastEl);
    }
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.hidden = false;
    toastEl.innerHTML =
      '<span>' + esc(message) + '</span>' +
      '<div class="ham-ed-toast__actions">' +
      (revId ? '<button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="undo-rev" data-rev="' + revId + '">' + esc(tr('btn_undo')) + '</button>' : '') +
      '<button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="dismiss-toast">✕</button>' +
      '</div>';
    toastTimer = setTimeout(function () { if (toastEl) toastEl.hidden = true; }, 12000);
  }

  function closeActiveModal(force) {
    if (!activeBackdrop) return;
    if (!force && dirtyForm && !window.confirm(tr('unsaved_confirm'))) return;
    dirtyForm = false;
    activeBackdrop.remove();
    activeBackdrop = null;
  }

  function openModalBox(title, bodyHtml, onMount) {
    closeActiveModal(true);
    closeMobPanel();
    ensureUiRoot();
    var bd = document.createElement('div');
    bd.className = 'ham-ed-backdrop';
    bd.innerHTML =
      '<div class="ham-ed-modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<h2 class="ham-ed-modal__title">' + esc(title) + '</h2>' + bodyHtml + '</div>';
    bd.addEventListener('click', function (ev) { if (ev.target === bd) closeActiveModal(false); });
    uiRoot.appendChild(bd);
    activeBackdrop = bd;
    if (onMount) onMount(bd);
  }

  function openDrawer(title, bodyHtml, footHtml, onMount) {
    closeActiveModal(true);
    closeMobPanel();
    ensureUiRoot();
    var bd = document.createElement('div');
    bd.className = 'ham-ed-backdrop ham-ed-backdrop--drawer';
    bd.innerHTML =
      '<div class="ham-ed-drawer" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="ham-ed-drawer__head"><h2>' + esc(title) + '</h2>' +
      '<button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="close-modal">' + esc(tr('btn_close')) + '</button></div>' +
      '<div class="ham-ed-drawer__body">' + bodyHtml + '</div>' +
      (footHtml ? '<div class="ham-ed-drawer__foot">' + footHtml + '</div>' : '') +
      '</div>';
    bd.addEventListener('click', function (ev) { if (ev.target === bd) closeActiveModal(false); });
    uiRoot.appendChild(bd);
    activeBackdrop = bd;

    bd.querySelectorAll('form').forEach(function (f) {
      f.addEventListener('input', function () { dirtyForm = true; });
      f.addEventListener('change', function () { dirtyForm = true; });
    });
    if (onMount) onMount(bd);
  }

  // --------------------------------------------------------------------------
  // Password Gate Modal (Salted SHA-256 Verification)
  // --------------------------------------------------------------------------
  function openPasswordModal() {
    var html =
      '<p class="ham-ed-hint" style="margin-bottom:1rem;">' + esc(tr('login_lead')) + '</p>' +
      '<div id="ham-pw-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-pw-form">' +
      '<div class="ham-ed-field"><label for="ham-pw-input">' + esc(tr('login_placeholder')) + '</label>' +
      '<input id="ham-pw-input" name="password" type="password" autocomplete="current-password" required></div>' +
      '<div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.75rem;">' +
      '<button type="submit" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('login_submit')) + '</button>' +
      '<button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('login_cancel')) + '</button>' +
      '</div></form>';

    openModalBox(tr('login_title'), html, function (bd) {
      var input = bd.querySelector('#ham-pw-input');
      var errBox = bd.querySelector('#ham-pw-err');
      var form = bd.querySelector('#ham-pw-form');
      if (input) input.focus();

      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (Date.now() < lockUntil) {
          errBox.textContent = tr('login_rate');
          errBox.hidden = false;
          return;
        }
        sha256Hex(AUTH_SALT + String(input.value || '')).then(function (digest) {
          if (digest === AUTH_HASH) {
            wrongAttempts = 0;
            try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
            closeActiveModal(true);
            activateEditorMode();
          } else {
            wrongAttempts++;
            if (wrongAttempts >= 5) {
              lockUntil = Date.now() + 30000;
              wrongAttempts = 0;
              errBox.textContent = tr('login_rate');
            } else {
              errBox.textContent = tr('login_err');
            }
            errBox.hidden = false;
            input.value = '';
            input.focus();
          }
        });
      });
    });
  }

  function activateEditorMode() {
    ensureStateLoaded().then(function () {
      editorActive = true;
      document.documentElement.classList.add('ham-editor-on');
      mountEditorBar();
      renderCurrentPage();
    });
  }

  function deactivateEditorMode() {
    closeActiveModal(true);
    editorActive = false;
    document.documentElement.classList.remove('ham-editor-on');
    document.documentElement.style.removeProperty('--ham-ed-bar-h');
    if (barEl) { barEl.remove(); barEl = null; }
    if (toastEl) toastEl.hidden = true;
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(GUARDRAIL_KEY);
    } catch (e) {}
    guardrailUnlocked = false;
    renderCurrentPage();
  }

  // --------------------------------------------------------------------------
  // Drawer 1: Balanced Overview (1 Full-Width Primary + 2x2 Grid + Separated Danger Zone)
  // --------------------------------------------------------------------------
  function openOverviewDrawer() {
    var upcoming = ((storeState.en.eventsPage && storeState.en.eventsPage.events) || []).filter(function (e) {
      return !e.hidden && e.section !== 'archive';
    }).length;
    var activeProj = (storeState.en.projects || []).filter(function (p) { return !p.hidden; }).length;
    var newEnq = countNewEnquiries();
    var revCount = (storeState.revisions || []).length;

    var body =
      '<p class="ham-ed-hint" style="margin-bottom:1rem;">' + esc(tr('overview_lead')) + '</p>' +
      '<div class="ham-ed-stats">' +
      '<div class="ham-ed-stat"><span class="ham-ed-stat__num">' + upcoming + '</span><span class="ham-ed-stat__lbl">' + esc(tr('stat_upcoming')) + '</span></div>' +
      '<div class="ham-ed-stat"><span class="ham-ed-stat__num">' + activeProj + '</span><span class="ham-ed-stat__lbl">' + esc(tr('stat_projects')) + '</span></div>' +
      '<div class="ham-ed-stat"><span class="ham-ed-stat__num">' + newEnq + '</span><span class="ham-ed-stat__lbl">' + esc(tr('stat_enquiries')) + '</span></div>' +
      '<div class="ham-ed-stat"><span class="ham-ed-stat__num">' + revCount + '</span><span class="ham-ed-stat__lbl">' + esc(tr('stat_revisions')) + '</span></div>' +
      '</div>' +
      '<div class="ham-ed-quick-grid">' +
      '<button type="button" class="ham-ed-quick-tile ham-ed-quick-tile--primary" data-ed-act="add-event"><span class="ham-ed-quick-tile__title">' + esc(tr('qa_event_t')) + '</span><span class="ham-ed-quick-tile__desc">' + esc(tr('qa_event_d')) + '</span></button>' +
      '<button type="button" class="ham-ed-quick-tile" data-ed-act="open-drawer" data-drawer="pages" data-focus="photos"><span class="ham-ed-quick-tile__title">' + esc(tr('qa_photo_t')) + '</span><span class="ham-ed-quick-tile__desc">' + esc(tr('qa_photo_d')) + '</span></button>' +
      '<button type="button" class="ham-ed-quick-tile" data-ed-act="open-drawer" data-drawer="pages"><span class="ham-ed-quick-tile__title">' + esc(tr('qa_page_t')) + '</span><span class="ham-ed-quick-tile__desc">' + esc(tr('qa_page_d')) + '</span></button>' +
      '<button type="button" class="ham-ed-quick-tile" data-ed-act="open-drawer" data-drawer="projects"><span class="ham-ed-quick-tile__title">' + esc(tr('qa_proj_t')) + '</span><span class="ham-ed-quick-tile__desc">' + esc(tr('qa_proj_d')) + '</span></button>' +
      '<button type="button" class="ham-ed-quick-tile" data-ed-act="open-drawer" data-drawer="enquiries"><span class="ham-ed-quick-tile__title">' + esc(tr('qa_enq_t')) + ' (' + newEnq + ')</span><span class="ham-ed-quick-tile__desc">' + esc(tr('qa_enq_d')) + '</span></button>' +
      '</div>' +
      '<div class="ham-ed-section-divider">' +
      '<h3 style="margin:0 0 0.45rem;font-size:15px;color:#102033;font-family:var(--font-sans,Inter,sans-serif);">' + esc(tr('tools_title')) + '</h3>' +
      '<p class="ham-ed-hint" style="margin-bottom:0.8rem;">' + esc(tr('persistence_note')) + '</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:0.45rem;">' +
      '<button type="button" class="ham-ed-btn" data-ed-act="open-drawer" data-drawer="revisions">' + esc(tr('btn_revisions')) + ' (' + revCount + ')</button>' +
      '<button type="button" class="ham-ed-btn" data-ed-act="export-json">' + esc(tr('btn_export')) + '</button>' +
      '<label class="ham-ed-btn" style="cursor:pointer;">' + esc(tr('btn_import')) + '<input type="file" accept="application/json" data-ed-import hidden></label>' +
      '</div></div>' +
      '<div class="ham-ed-danger-zone">' +
      '<div><strong style="font-size:13.5px;color:#861626;">' + esc(tr('danger_title')) + '</strong><p class="ham-ed-hint">' + esc(tr('danger_desc')) + '</p></div>' +
      '<button type="button" class="ham-ed-btn ham-ed-btn--danger" data-ed-act="reset-site">' + esc(tr('btn_reset')) + '</button>' +
      '</div>';

    openDrawer(tr('overview_title'), body, '', function (bd) {
      var imp = bd.querySelector('[data-ed-import]');
      if (imp) {
        imp.addEventListener('change', function () {
          var f = imp.files && imp.files[0];
          if (!f) return;
          var r = new FileReader();
          r.onload = function () {
            try {
              var parsed = JSON.parse(String(r.result || ''));
              if (!parsed.en || !parsed.uk) throw new Error('bad');
              var err = validateContent(parsed.en, parsed.uk);
              if (err) { window.alert(err); return; }
              storeState.en = sanitizeTree(parsed.en);
              storeState.uk = sanitizeTree(parsed.uk);
              storeState.photos = parsed.photos || {};
              storeState.enquiries = parsed.enquiries || storeState.enquiries || [];
              localStorage.setItem(HAS_EDITS_KEY, '1');
              dbSet('cms_state', storeState).then(function () {
                closeActiveModal(true);
                renderCurrentPage();
                showUndoToast(tr('import_done'), null);
              });
            } catch (e) {
              window.alert(tr('import_err'));
            }
          };
          r.readAsText(f);
        });
      }
    });
  }

  // --------------------------------------------------------------------------
  // Drawer 2: 3-Click Add / Edit Event (100% Translated + Aligned 2-Col Inputs)
  // --------------------------------------------------------------------------
  function openEventForm(editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var evEn = isEdit ? storeState.en.eventsPage.events[editIdx] : null;
    var evUk = isEdit ? storeState.uk.eventsPage.events[editIdx] : null;
    var dtDefault = evEn && evEn.startIso ? String(evEn.startIso).slice(0, 16) : '';
    var dtEndDefault = evEn && evEn.endIso ? String(evEn.endIso).slice(0, 16) : '';

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-event-form">' +
      pairRow({ id: 'ev_t', nameUk: 'title_uk', nameEn: 'title_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: evUk ? evUk.title : '', valEn: evEn ? evEn.title : '', required: true }) +
      '<div class="ham-ed-grid-2">' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="ev_start">' + esc(tr('lbl_start_dt')) + ' <span class="ham-ed-tip" title="' + esc(tr('tip_ics')) + '">?</span></label></div><input id="ev_start" name="start_dt" type="datetime-local" value="' + esc(dtDefault) + '"></div>' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="ev_end">' + esc(tr('lbl_end_dt')) + '</label></div><input id="ev_end" name="end_dt" type="datetime-local" value="' + esc(dtEndDefault) + '"></div>' +
      '</div>' +
      pairRow({ id: 'ev_v', nameUk: 'venue_uk', nameEn: 'venue_en', lblUk: tr('lbl_venue_uk'), lblEn: tr('lbl_venue_en'), valUk: evUk ? evUk.venue : '', valEn: evEn ? evEn.venue : '', phUk: tr('ph_venue_uk'), phEn: tr('ph_venue_en') }) +
      pairRow({ id: 'ev_s', nameUk: 'summary_uk', nameEn: 'summary_en', lblUk: tr('lbl_summary_uk'), lblEn: tr('lbl_summary_en'), valUk: evUk ? evUk.summary : '', valEn: evEn ? evEn.summary : '', type: 'textarea', required: true }) +
      '<div class="ham-ed-grid-2">' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="ev_photo">' + esc(tr('lbl_photo_opt')) + ' <span class="ham-ed-tip" title="' + esc(tr('tip_photo')) + '">?</span></label></div><input id="ev_photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><p id="ev_photo_info" class="ham-ed-hint"></p></div>' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><span></span></div><label class="ham-ed-checkbox"><input type="checkbox" name="show_home" value="1"' + (evEn && evEn.showOnHome ? ' checked' : '') + '><span>' + esc(tr('btn_home_off')) + '</span></label></div>' +
      '</div></form>';

    var foot =
      '<button type="submit" form="ham-event-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(isEdit ? tr('btn_save') : tr('btn_publish_event')) + '</button>' +
      '<button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_event'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-event-form');
      var errBox = bd.querySelector('#ham-form-err');
      var photoInput = bd.querySelector('#ev_photo');
      var photoInfo = bd.querySelector('#ev_photo_info');
      var optimizedPhoto = null;

      photoInput.addEventListener('change', function () {
        var f = photoInput.files && photoInput.files[0];
        if (!f) return;
        optimizeImageFile(f).then(function (opt) {
          optimizedPhoto = opt;
          photoInfo.textContent = 'OK: ' + opt.width + 'x' + opt.height + 'px (' + opt.sizeKb + ' KB)';
        }).catch(function (e) { errBox.textContent = e.message; errBox.hidden = false; });
      });

      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var tUk = String(fd.get('title_uk') || '').trim();
        var tEn = String(fd.get('title_en') || '').trim() || tUk;
        if (!tUk) tUk = tEn;
        var vUk = String(fd.get('venue_uk') || '').trim() || 'Кембридж, Велика Британія';
        var vEn = String(fd.get('venue_en') || '').trim() || 'Cambridge, United Kingdom';
        var sUk = String(fd.get('summary_uk') || '').trim();
        var sEn = String(fd.get('summary_en') || '').trim() || sUk;
        if (!sUk) sUk = sEn;
        var showHome = fd.get('show_home') === '1';

        var dtStartVal = String(fd.get('start_dt') || '').trim();
        var dtEndVal = String(fd.get('end_dt') || '').trim();
        var startDate = dtStartVal ? new Date(dtStartVal) : new Date(Date.now() + 14 * 86400000);
        if (isNaN(startDate.getTime())) startDate = new Date(Date.now() + 14 * 86400000);
        var endDate = dtEndVal ? new Date(dtEndVal) : new Date(startDate.getTime() + 7200000);
        if (isNaN(endDate.getTime())) endDate = new Date(startDate.getTime() + 7200000);

        function toIcs(dObj) { return dObj.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'; }
        var dateLabelEn = startDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
        var dateLabelUk = startDate.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
        var slug = isEdit ? evEn.slug : slugify(tEn, 'event') + '-' + startDate.toISOString().slice(0, 10).replace(/-/g, '');
        var imgFile = isEdit ? evEn.image : 'proj-concerts.jpg';

        commitChange(
          function (en, uk, photos) {
            if (optimizedPhoto) {
              imgFile = 'event-' + slug + '.jpg';
              photos[imgFile] = optimizedPhoto.dataUrl;
            }
            var objEn = { slug: slug, section: isEdit ? evEn.section : 'upcoming', showOnHome: showHome, title: tEn, dateLabel: isEdit && !dtStartVal ? evEn.dateLabel : dateLabelEn, venue: vEn, image: imgFile, imageAlt: tEn + ' - Ukrainian HAM Cambridge', startIso: startDate.toISOString(), endIso: endDate.toISOString(), icsStart: toIcs(startDate), icsEnd: toIcs(endDate), summary: sEn };
            var objUk = { slug: slug, section: isEdit ? evUk.section : 'upcoming', showOnHome: showHome, title: tUk, dateLabel: isEdit && !dtStartVal ? evUk.dateLabel : dateLabelUk, venue: vUk, image: imgFile, imageAlt: tUk + ' - Ukrainian HAM Кембридж', startIso: startDate.toISOString(), endIso: endDate.toISOString(), icsStart: toIcs(startDate), icsEnd: toIcs(endDate), summary: sUk };
            if (isEdit) { en.eventsPage.events[editIdx] = objEn; uk.eventsPage.events[editIdx] = objUk; }
            else { en.eventsPage.events.unshift(objEn); uk.eventsPage.events.unshift(objUk); }
          },
          (isEdit ? 'Оновлено подію: ' : 'Додано подію: ') + tUk,
          (isEdit ? 'Updated event: ' : 'Added event: ') + tEn
        ).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  // --------------------------------------------------------------------------
  // Drawer 3: Projects / History / Digest / White Bird Hub (With Thumbnails + Photo + Delete)
  // --------------------------------------------------------------------------
  function openProjectsHubDrawer(activeTab) {
    var tab = activeTab || 'projects';
    var tabs = [
      { k: 'projects', l: tr('tab_projects') },
      { k: 'history', l: tr('tab_history') },
      { k: 'digest', l: tr('tab_digest') },
      { k: 'white_bird', l: tr('tab_white_bird') }
    ];

    var listEn = tab === 'projects' ? storeState.en.projects : tab === 'history' ? storeState.en.history.entries : tab === 'digest' ? storeState.en.digest.rubrics : storeState.en.whiteBird.pillars;
    var listUk = tab === 'projects' ? storeState.uk.projects : tab === 'history' ? storeState.uk.history.entries : tab === 'digest' ? storeState.uk.digest.rubrics : storeState.uk.whiteBird.pillars;
    var addBtn =
      tab === 'projects'
        ? '<button type="button" class="ham-ed-btn ham-ed-btn--primary" data-ed-act="add-project">' + esc(tr('btn_add_project')) + '</button>'
        : tab === 'history'
          ? '<button type="button" class="ham-ed-btn ham-ed-btn--primary" data-ed-act="add-history">' + esc(tr('btn_add_milestone')) + '</button>'
          : '<button type="button" class="ham-ed-btn ham-ed-btn--primary" data-ed-act="add-simple" data-col="' + tab + '">' + esc(tab === 'digest' ? tr('btn_add_rubric') : tr('btn_add_stage')) + '</button>';

    function resolveHubThumb(item) {
      if (tab === 'projects') return item.image || 'proj-fine-art.jpg';
      if (tab === 'history') {
        var m0 = item.media && item.media[0];
        if (m0) return m0.type === 'video' ? (m0.poster || 'history-banner.jpg') : (m0.src || 'history-banner.jpg');
        return 'history-banner.jpg';
      }
      return tab === 'digest' ? 'digest-infoham.jpg' : 'proj-white-bird.jpg';
    }

    var rowsHtml = (listEn || [])
      .map(function (itemEn, i) {
        var itemUk = (listUk && listUk[i]) || itemEn;
        var title = uiLang === 'en' ? itemEn.title : itemUk.title;
        var thumbFile = resolveHubThumb(itemEn);
        var editAttr =
          tab === 'projects'
            ? 'data-ed-act="edit-project" data-idx="' + i + '"'
            : tab === 'history'
              ? 'data-ed-act="edit-history" data-idx="' + i + '"'
              : 'data-ed-act="edit-simple" data-col="' + tab + '" data-idx="' + i + '"';
        var photoBtn = tab === 'projects'
          ? '<button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="replace-photo" data-file="' + esc(thumbFile) + '" title="' + esc(tr('btn_replace_photo')) + '">📷</button>'
          : '';
        return (
          '<div class="ham-ed-row' + (itemEn.hidden ? ' ham-ed-hidden-card' : '') + '"><div class="ham-ed-row__main">' +
          '<img class="ham-ed-row__thumb" src="' + esc(resolveImageSrc(thumbFile)) + '" alt="">' +
          '<div><p class="ham-ed-row__title">' + (i + 1) + '. ' + esc(title) + '</p>' +
          '<p class="ham-ed-row__meta"><span class="ham-ed-pill ham-ed-pill--ok">UA ✓</span> <span class="ham-ed-pill ham-ed-pill--ok">EN ✓</span></p></div></div>' +
          '<div class="ham-ed-row__actions">' +
          '<button type="button" class="ham-ed-btn ham-ed-btn--sm" ' + editAttr + '>' + esc(tr('btn_edit')) + '</button>' +
          photoBtn +
          '<button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="list-op" data-col="' + tab + '" data-op="up" data-idx="' + i + '" data-reopen-hub="' + tab + '">↑</button>' +
          '<button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="list-op" data-col="' + tab + '" data-op="down" data-idx="' + i + '" data-reopen-hub="' + tab + '">↓</button>' +
          '<button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="list-op" data-col="' + tab + '" data-op="toggle_hide" data-idx="' + i + '" data-reopen-hub="' + tab + '">' + esc(itemEn.hidden ? tr('btn_show') : tr('btn_hide')) + '</button>' +
          '<button type="button" class="ham-ed-btn ham-ed-btn--sm ham-ed-btn--danger" data-ed-act="list-op" data-col="' + tab + '" data-op="delete" data-idx="' + i + '" data-reopen-hub="' + tab + '">' + esc(tr('btn_delete')) + '</button>' +
          '</div></div>'
        );
      })
      .join('');

    var tabsHtml = tabs
      .map(function (tb) {
        return '<button type="button" class="ham-ed-tab' + (tb.k === tab ? ' is-active' : '') + '" data-ed-act="open-drawer" data-drawer="projects" data-tab="' + tb.k + '">' + esc(tb.l) + '</button>';
      })
      .join('');

    openDrawer(tr('nav_projects'), '<div class="ham-ed-tabs">' + tabsHtml + '</div><div style="margin-bottom:0.85rem;">' + addBtn + '</div><div class="ham-ed-rows">' + rowsHtml + '</div>', '');
  }

  // --------------------------------------------------------------------------
  // Drawer 4: Clean Pages & Photos Drawer (Dropdown Picker - Zero Wrapping!)
  // --------------------------------------------------------------------------
  function openPagesDrawer(targetPageKey, focusSection) {
    var key = targetPageKey || pageKey;
    var meta = PAGE_REGISTRY[0];
    for (var i = 0; i < PAGE_REGISTRY.length; i++) {
      if (PAGE_REGISTRY[i].key === key) { meta = PAGE_REGISTRY[i]; break; }
    }

    var optionsHtml = PAGE_REGISTRY.map(function (p) {
      var lockMark = p.locked && !guardrailUnlocked ? ' 🔒' : '';
      var lbl = (uiLang === 'en' ? p.en : p.uk) + lockMark;
      return '<option value="' + p.key + '"' + (p.key === key ? ' selected' : '') + '>' + esc(lbl) + '</option>';
    }).join('');

    var pageHref = rootRel + siteLang + '/' + meta.path;
    var pickerHtml =
      '<div class="ham-ed-page-picker">' +
      '<label for="ham-page-select" style="font-size:13px;font-weight:700;color:#102033;">' + esc(tr('select_page_lbl')) + ':</label>' +
      '<select id="ham-page-select">' + optionsHtml + '</select>' +
      '<a class="ham-ed-btn ham-ed-btn--sm" href="' + esc(pageHref) + '">' + esc(tr('btn_open_page')) + '</a>' +
      '</div>';

    var lockedBlock = meta.locked && !guardrailUnlocked;
    var formHtml = '';
    if (lockedBlock) {
      formHtml =
        '<div class="ham-ed-alert ham-ed-alert--warn">' + esc(tr('guardrail_confirm')) + '</div>' +
        '<button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="unlock-guardrail" data-reopen-page="' + key + '">🔒 ' + esc(tr('guardrail_locked')) + '</button>';
    } else {
      var fields = getPageFields(key);
      var pairs = fields
        .map(function (f, idx) {
          var vUk = getNested(storeState.uk, f.p);
          var vEn = getNested(storeState.en, f.p);
          var lbl = uiLang === 'en' ? f.en : f.uk;
          var enPill = vEn.trim() ? '<span class="ham-ed-pill ham-ed-pill--ok">EN ✓</span>' : '<span class="ham-ed-pill ham-ed-pill--warn">EN !</span>';
          return (
            '<div class="ham-ed-pair"><div class="ham-ed-pair__head"><span class="ham-ed-pair__title">' + esc(lbl) + '</span>' +
            '<div style="display:flex;gap:0.35rem;align-items:center;"><span class="ham-ed-pill ham-ed-pill--ok">UA ✓</span>' + enPill + '</div></div>' +
            pairRow({ id: 'pf_' + idx, nameUk: 'uk_' + idx, nameEn: 'en_' + idx, lblUk: 'UA', lblEn: 'EN', valUk: vUk, valEn: vEn, type: f.t }) +
            '</div>'
          );
        })
        .join('');

      var extraShortcuts = '';
      if (key === 'about') {
        extraShortcuts = '<div style="margin-bottom:0.85rem;"><button type="button" class="ham-ed-btn" data-ed-act="edit-about-who">✎ ' + esc(tr('btn_edit_section')) + ' (Who We Are &amp; Mission)</button></div>';
      } else if (key === 'contact') {
        extraShortcuts = '<div style="margin-bottom:0.85rem;"><button type="button" class="ham-ed-btn" data-ed-act="edit-contact-direct">✎ ' + esc(tr('btn_edit_direct')) + '</button></div>';
      } else if (key === 'donate') {
        extraShortcuts = '<div style="margin-bottom:0.85rem;"><button type="button" class="ham-ed-btn" data-ed-act="edit-donate-membership">✎ ' + esc(tr('btn_edit_section')) + ' (Membership Steps)</button></div>';
      }

      formHtml = extraShortcuts + '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div><form id="ham-page-form">' + pairs + '</form>';
    }

    var photoHtml = '';
    if (meta.photos && meta.photos.length) {
      var tiles = meta.photos
        .map(function (file) {
          return (
            '<div class="ham-ed-photo-tile"><img src="' + esc(resolveImageSrc(file)) + '" alt="">' +
            '<div class="ham-ed-photo-tile__body"><p class="ham-ed-photo-tile__name">' + esc(file) + '</p>' +
            '<button type="button" class="ham-ed-btn ham-ed-btn--sm ham-ed-btn--primary" style="width:100%;" data-ed-act="replace-photo" data-file="' + esc(file) + '">📷 ' + esc(tr('btn_replace_photo')) + '</button>' +
            '</div></div>'
          );
        })
        .join('');
      photoHtml =
        '<section id="ham-drawer-photos" class="ham-ed-section-divider">' +
        '<h3 style="margin:0 0 0.25rem;font-size:15.5px;color:#102033;font-family:var(--font-sans,Inter,sans-serif);">📷 ' + esc(tr('qa_photo_t')) + '</h3>' +
        '<p class="ham-ed-hint">' + esc(tr('tip_photo')) + '</p>' +
        '<div class="ham-ed-photo-grid">' + tiles + '</div></section>';
    }

    var foot = lockedBlock
      ? ''
      : '<button type="submit" form="ham-page-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button>' +
        '<button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(tr('nav_pages') + ': ' + (uiLang === 'en' ? meta.en : meta.uk), pickerHtml + formHtml + photoHtml, foot, function (bd) {
      var sel = bd.querySelector('#ham-page-select');
      if (sel) {
        sel.addEventListener('change', function () {
          openPagesDrawer(sel.value, '');
        });
      }
      if (focusSection === 'photos') {
        var ph = bd.querySelector('#ham-drawer-photos');
        if (ph) ph.scrollIntoView({ behavior: 'smooth' });
      }
      var form = bd.querySelector('#ham-page-form');
      var errBox = bd.querySelector('#ham-form-err');
      if (!form) return;
      var fields = getPageFields(key);
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        commitChange(
          function (en, uk) {
            fields.forEach(function (f, idx) {
              var vUk = String(fd.get('uk_' + idx) || '').trim();
              var vEn = String(fd.get('en_' + idx) || '').trim();
              if (vUk) setNested(uk, f.p, vUk);
              if (vEn) setNested(en, f.p, vEn);
            });
          },
          'Оновлено сторінку: ' + meta.uk,
          'Updated page: ' + meta.en
        ).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  // --------------------------------------------------------------------------
  // Specialized Forms (100% Translated, Aligned 2-Col Inputs, Full Coverage)
  // --------------------------------------------------------------------------
  function openProjectForm(editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var pEn = isEdit ? storeState.en.projects[editIdx] : null;
    var pUk = isEdit ? storeState.uk.projects[editIdx] : null;

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-proj-form">' +
      pairRow({ id: 'pr_t', nameUk: 'title_uk', nameEn: 'title_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: pUk ? pUk.title : '', valEn: pEn ? pEn.title : '', required: true }) +
      pairRow({ id: 'pr_p', nameUk: 'period_uk', nameEn: 'period_en', lblUk: tr('lbl_period_uk'), lblEn: tr('lbl_period_en'), valUk: pUk ? pUk.period || '' : '', valEn: pEn ? pEn.period || '' : '', phUk: tr('ph_period_uk'), phEn: tr('ph_period_en') }) +
      pairRow({ id: 'pr_s', nameUk: 'summary_uk', nameEn: 'summary_en', lblUk: tr('lbl_summary_uk'), lblEn: tr('lbl_summary_en'), valUk: pUk ? pUk.summary : '', valEn: pEn ? pEn.summary : '', type: 'textarea', required: true }) +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="pr_photo">' + esc(tr('lbl_photo_opt')) + ' <span class="ham-ed-tip" title="' + esc(tr('tip_photo')) + '">?</span></label></div><input id="pr_photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><p id="pr_photo_info" class="ham-ed-hint"></p></div>' +
      '</form>';

    var foot = '<button type="submit" form="ham-proj-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_project'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-proj-form');
      var errBox = bd.querySelector('#ham-form-err');
      var photoInput = bd.querySelector('#pr_photo');
      var photoInfo = bd.querySelector('#pr_photo_info');
      var optimized = null;

      photoInput.addEventListener('change', function () {
        var f = photoInput.files && photoInput.files[0];
        if (!f) return;
        optimizeImageFile(f).then(function (opt) {
          optimized = opt;
          photoInfo.textContent = 'OK: ' + opt.width + 'x' + opt.height + 'px (' + opt.sizeKb + ' KB)';
        }).catch(function (e) { errBox.textContent = e.message; errBox.hidden = false; });
      });

      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var tUk = String(fd.get('title_uk') || '').trim();
        var tEn = String(fd.get('title_en') || '').trim() || tUk;
        var pUkV = String(fd.get('period_uk') || '').trim();
        var pEnV = String(fd.get('period_en') || '').trim() || pUkV;
        var sUk = String(fd.get('summary_uk') || '').trim();
        var sEn = String(fd.get('summary_en') || '').trim() || sUk;
        var id = isEdit ? pEn.id : slugify(tEn, 'project');
        var img = isEdit ? pEn.image : 'proj-fine-art.jpg';

        commitChange(
          function (en, uk, photos) {
            if (optimized) {
              img = isEdit ? pEn.image : 'proj-' + id + '-' + Date.now() + '.jpg';
              photos[img] = optimized.dataUrl;
            }
            var oEn = { id: id, title: tEn, period: pEnV, category: 'community-development', image: img, imageAlt: tEn + ' - Ukrainian HAM Cambridge', summary: sEn, hidden: isEdit ? !!pEn.hidden : false };
            var oUk = { id: id, title: tUk, period: pUkV, category: 'community-development', image: img, imageAlt: tUk + ' - Ukrainian HAM Кембридж', summary: sUk, hidden: isEdit ? !!pUk.hidden : false };
            if (isEdit) { en.projects[editIdx] = oEn; uk.projects[editIdx] = oUk; }
            else { en.projects.push(oEn); uk.projects.push(oUk); }
          },
          (isEdit ? 'Оновлено проєкт: ' : 'Додано проєкт: ') + tUk,
          (isEdit ? 'Updated project: ' : 'Added project: ') + tEn
        ).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openReplacePhotoModal(filename, teamTarget) {
    var currentSrc = filename ? resolveImageSrc(filename) : rootRel + 'assets/images/ham-logo.jpg';
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<div style="margin-bottom:0.85rem;"><img id="ham-ph-prev" src="' + esc(currentSrc) + '" alt="" style="width:100%;max-height:220px;object-fit:cover;border-radius:6px;border:1px solid #E2E8F0;"></div>' +
      '<p class="ham-ed-hint" style="margin-bottom:0.85rem;">' + esc(tr('tip_photo')) + '</p>' +
      '<form id="ham-photo-form">' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="ph_file">' + esc(filename || tr('lbl_portrait_opt')) + '</label></div><input id="ph_file" type="file" accept="image/jpeg,image/png,image/webp" required><p id="ph_info" class="ham-ed-hint"></p></div>' +
      pairRow({ id: 'ph_alt', nameUk: 'alt_uk', nameEn: 'alt_en', lblUk: tr('lbl_alt_uk'), lblEn: tr('lbl_alt_en') }) +
      '</form>';

    var foot = '<button type="submit" form="ham-photo-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer('📷 ' + tr('btn_replace_photo'), body, foot, function (bd) {
      var input = bd.querySelector('#ph_file');
      var prev = bd.querySelector('#ham-ph-prev');
      var info = bd.querySelector('#ph_info');
      var errBox = bd.querySelector('#ham-form-err');
      var form = bd.querySelector('#ham-photo-form');
      var optimized = null;

      input.addEventListener('change', function () {
        var f = input.files && input.files[0];
        if (!f) return;
        optimizeImageFile(f).then(function (opt) {
          optimized = opt;
          prev.src = opt.dataUrl;
          info.textContent = 'OK: ' + opt.width + 'x' + opt.height + 'px (' + opt.sizeKb + ' KB)';
          errBox.hidden = true;
        }).catch(function (e) { errBox.textContent = e.message; errBox.hidden = false; });
      });

      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (!optimized) { errBox.textContent = tr('lbl_select_photo_first'); errBox.hidden = false; return; }
        var fd = new FormData(form);
        var altUk = String(fd.get('alt_uk') || '').trim();
        var altEn = String(fd.get('alt_en') || '').trim();

        commitChange(
          function (en, uk, photos) {
            if (teamTarget) {
              var tIdx = teamTarget.idx;
              if (teamTarget.scope === 'wb_committee') {
                var cEn = en.whiteBird.committeeMembers[tIdx];
                var cUk = uk.whiteBird.committeeMembers[tIdx];
                if (!cEn || !cUk) return;
                var cName = cEn.image || ('wb-committee-' + tIdx + '-' + Date.now() + '.jpg');
                photos[cName] = optimized.dataUrl;
                cEn.image = cName;
                cUk.image = cName;
                if (altEn) cEn.imageAlt = altEn;
                if (altUk) cUk.imageAlt = altUk;
                return;
              }
              var grp = teamTarget.group;
              var fname = (en.team[grp][tIdx] && en.team[grp][tIdx].image) || ('team-' + grp + '-' + tIdx + '-' + Date.now() + '.jpg');
              photos[fname] = optimized.dataUrl;
              en.team[grp][tIdx].image = fname;
              uk.team[grp][tIdx].image = fname;
              if (altEn) en.team[grp][tIdx].imageAlt = altEn;
              if (altUk) uk.team[grp][tIdx].imageAlt = altUk;
              return;
            }
            photos[filename] = optimized.dataUrl;
            function applyAlt(root, val) {
              if (!val) return;
              if (filename === 'hero-cambridge-flag.jpg') root.home.heroPhotoAlt = val;
              if (filename === 'community-vyshyvankas.jpg') root.about.galleryAlt = val;
              if (filename === 'history-banner.jpg') root.history.coverAlt = val;
              if (filename === 'digest-infoham.jpg') root.digest.imageAlt = val;
              if (filename === 'proj-white-bird.jpg') root.whiteBird.imageAlt = val;
              if (filename === 'act-volunteers-hall.jpg') root.volunteer.heroImageAlt = val;
              if (filename === 'donate-membership.jpg') root.donate.membershipPhotoAlt = val;
              ['activities', 'projects'].forEach(function (col) {
                (root[col] || []).forEach(function (it) { if (it.image === filename) it.imageAlt = val; });
              });
              ((root.eventsPage && root.eventsPage.events) || []).forEach(function (it) { if (it.image === filename) it.imageAlt = val; });
            }
            applyAlt(uk, altUk);
            applyAlt(en, altEn);
          },
          'Замінено фото',
          'Replaced photo'
        ).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openLinkCardForm(kind, idx) {
    var cEn = kind === 'pathway' ? storeState.en.home.welcomeCards[idx] : storeState.en.home.spotlights[idx];
    var cUk = kind === 'pathway' ? storeState.uk.home.welcomeCards[idx] : storeState.uk.home.spotlights[idx];
    if (!cEn || !cUk) return;

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-lc-form">' +
      pairRow({ id: 'lc_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: cUk.title, valEn: cEn.title, required: true }) +
      pairRow({ id: 'lc_x', nameUk: 'x_uk', nameEn: 'x_en', lblUk: tr('lbl_summary_uk'), lblEn: tr('lbl_summary_en'), valUk: cUk.text, valEn: cEn.text, type: 'textarea', required: true }) +
      pairRow({ id: 'lc_l', nameUk: 'l_uk', nameEn: 'l_en', lblUk: tr('lbl_link_uk'), lblEn: tr('lbl_link_en'), valUk: cUk.linkLabel, valEn: cEn.linkLabel }) +
      '</form>';
    var foot = '<button type="submit" form="ham-lc-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(tr('btn_edit'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-lc-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        commitChange(function (en, uk) {
          var tEn = kind === 'pathway' ? en.home.welcomeCards[idx] : en.home.spotlights[idx];
          var tUk = kind === 'pathway' ? uk.home.welcomeCards[idx] : uk.home.spotlights[idx];
          tUk.title = String(fd.get('t_uk') || '').trim();
          tEn.title = String(fd.get('t_en') || '').trim() || tUk.title;
          tUk.text = String(fd.get('x_uk') || '').trim();
          tEn.text = String(fd.get('x_en') || '').trim() || tUk.text;
          tUk.linkLabel = String(fd.get('l_uk') || '').trim() || tUk.linkLabel;
          tEn.linkLabel = String(fd.get('l_en') || '').trim() || tEn.linkLabel;
        }, 'Оновлено картку головної', 'Updated home card').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openActivityForm(idx) {
    var aEn = storeState.en.activities[idx];
    var aUk = storeState.uk.activities[idx];
    if (!aEn || !aUk) return;
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-act-form">' +
      pairRow({ id: 'a_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: aUk.title, valEn: aEn.title, required: true }) +
      pairRow({ id: 'a_s', nameUk: 's_uk', nameEn: 's_en', lblUk: tr('lbl_short_uk'), lblEn: tr('lbl_short_en'), valUk: aUk.short, valEn: aEn.short, type: 'textarea' }) +
      pairRow({ id: 'a_b', nameUk: 'b_uk', nameEn: 'b_en', lblUk: tr('lbl_body_uk'), lblEn: tr('lbl_body_en'), valUk: aUk.body, valEn: aEn.body, type: 'textarea' }) +
      pairRow({ id: 'a_l', nameUk: 'l_uk', nameEn: 'l_en', lblUk: tr('lbl_bullets_uk'), lblEn: tr('lbl_bullets_en'), valUk: (aUk.bullets || []).join('\n'), valEn: (aEn.bullets || []).join('\n'), type: 'textarea' }) +
      '</form>';
    var foot = '<button type="submit" form="ham-act-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(tr('btn_edit'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-act-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        commitChange(function (en, uk) {
          uk.activities[idx].title = String(fd.get('t_uk') || '').trim();
          en.activities[idx].title = String(fd.get('t_en') || '').trim() || uk.activities[idx].title;
          uk.activities[idx].short = String(fd.get('s_uk') || '').trim();
          en.activities[idx].short = String(fd.get('s_en') || '').trim() || uk.activities[idx].short;
          uk.activities[idx].body = String(fd.get('b_uk') || '').trim();
          en.activities[idx].body = String(fd.get('b_en') || '').trim() || uk.activities[idx].body;
          var bUk = linesToArray(fd.get('l_uk'));
          var bEn = linesToArray(fd.get('l_en'));
          if (bUk.length) uk.activities[idx].bullets = bUk;
          if (bEn.length) en.activities[idx].bullets = bEn;
        }, 'Оновлено напрямок: ' + aUk.title, 'Updated activity: ' + aEn.title).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openAboutWhoForm() {
    var abEn = storeState.en.about;
    var abUk = storeState.uk.about;
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-about-form">' +
      pairRow({ id: 'ab_wt', nameUk: 'wt_uk', nameEn: 'wt_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: abUk.whoTitle, valEn: abEn.whoTitle, required: true }) +
      pairRow({ id: 'ab_wb', nameUk: 'wb_uk', nameEn: 'wb_en', lblUk: tr('lbl_paragraphs_uk'), lblEn: tr('lbl_paragraphs_en'), valUk: (abUk.whoBody || []).join('\n\n'), valEn: (abEn.whoBody || []).join('\n\n'), type: 'textarea' }) +
      pairRow({ id: 'ab_mt', nameUk: 'mt_uk', nameEn: 'mt_en', lblUk: 'Mission (UA)', lblEn: 'Mission (EN)', valUk: abUk.missionTitle, valEn: abEn.missionTitle }) +
      pairRow({ id: 'ab_mb', nameUk: 'mb_uk', nameEn: 'mb_en', lblUk: tr('lbl_body_uk'), lblEn: tr('lbl_body_en'), valUk: abUk.missionBody, valEn: abEn.missionBody, type: 'textarea' }) +
      pairRow({ id: 'ab_bn', nameUk: 'bn_uk', nameEn: 'bn_en', lblUk: tr('lbl_bullets_uk'), lblEn: tr('lbl_bullets_en'), valUk: (abUk.whoBenefits || []).join('\n'), valEn: (abEn.whoBenefits || []).join('\n'), type: 'textarea' }) +
      '</form>';
    var foot = '<button type="submit" form="ham-about-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(tr('btn_edit_section'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-about-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        commitChange(function (en, uk) {
          uk.about.whoTitle = String(fd.get('wt_uk') || '').trim();
          en.about.whoTitle = String(fd.get('wt_en') || '').trim() || uk.about.whoTitle;
          var pUk = paragraphsToArray(fd.get('wb_uk'));
          var pEn = paragraphsToArray(fd.get('wb_en'));
          if (pUk.length) uk.about.whoBody = pUk;
          if (pEn.length) en.about.whoBody = pEn;
          uk.about.missionTitle = String(fd.get('mt_uk') || '').trim();
          en.about.missionTitle = String(fd.get('mt_en') || '').trim() || uk.about.missionTitle;
          uk.about.missionBody = String(fd.get('mb_uk') || '').trim();
          en.about.missionBody = String(fd.get('mb_en') || '').trim() || uk.about.missionBody;
          var lUk = linesToArray(fd.get('bn_uk'));
          var lEn = linesToArray(fd.get('bn_en'));
          if (lUk.length) uk.about.whoBenefits = lUk;
          if (lEn.length) en.about.whoBenefits = lEn;
        }, 'Оновлено розділ «Про нас»', 'Updated About section').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openParagraphSectionForm(sectionKey) {
    var isDigest = sectionKey === 'digest';
    var enObj = isDigest ? storeState.en.digest : storeState.en.whiteBird;
    var ukObj = isDigest ? storeState.uk.digest : storeState.uk.whiteBird;
    var tKey = isDigest ? 'welcomeTitle' : 'overviewTitle';
    var bKey = isDigest ? 'welcomeBody' : 'overviewBody';

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-par-form">' +
      pairRow({ id: 'ps_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: ukObj[tKey], valEn: enObj[tKey], required: true }) +
      pairRow({ id: 'ps_b', nameUk: 'b_uk', nameEn: 'b_en', lblUk: tr('lbl_paragraphs_uk'), lblEn: tr('lbl_paragraphs_en'), valUk: (ukObj[bKey] || []).join('\n\n'), valEn: (enObj[bKey] || []).join('\n\n'), type: 'textarea', required: true }) +
      '</form>';
    var foot = '<button type="submit" form="ham-par-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(tr('btn_edit_section'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-par-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        commitChange(function (en, uk) {
          var tEn = isDigest ? en.digest : en.whiteBird;
          var tUk = isDigest ? uk.digest : uk.whiteBird;
          tUk[tKey] = String(fd.get('t_uk') || '').trim();
          tEn[tKey] = String(fd.get('t_en') || '').trim() || tUk[tKey];
          var pUk = paragraphsToArray(fd.get('b_uk'));
          var pEn = paragraphsToArray(fd.get('b_en'));
          if (pUk.length) tUk[bKey] = pUk;
          if (pEn.length) tEn[bKey] = pEn;
        }, 'Оновлено текст розділу', 'Updated section text').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openTeamCtaForm() {
    var tmEn = storeState.en.team;
    var tmUk = storeState.uk.team;
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-tcta-form">' +
      pairRow({ id: 'tc_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: tmUk.ctaTitle, valEn: tmEn.ctaTitle, required: true }) +
      pairRow({ id: 'tc_x', nameUk: 'x_uk', nameEn: 'x_en', lblUk: tr('lbl_summary_uk'), lblEn: tr('lbl_summary_en'), valUk: tmUk.ctaText, valEn: tmEn.ctaText, type: 'textarea', required: true }) +
      pairRow({ id: 'tc_b1', nameUk: 'b1_uk', nameEn: 'b1_en', lblUk: tr('lbl_btn1_uk'), lblEn: tr('lbl_btn1_en'), valUk: tmUk.ctaPrimary, valEn: tmEn.ctaPrimary }) +
      pairRow({ id: 'tc_b2', nameUk: 'b2_uk', nameEn: 'b2_en', lblUk: tr('lbl_btn2_uk'), lblEn: tr('lbl_btn2_en'), valUk: tmUk.ctaSecondary, valEn: tmEn.ctaSecondary }) +
      '</form>';
    var foot = '<button type="submit" form="ham-tcta-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(tr('btn_edit'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-tcta-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        commitChange(function (en, uk) {
          uk.team.ctaTitle = String(fd.get('t_uk') || '').trim();
          en.team.ctaTitle = String(fd.get('t_en') || '').trim() || uk.team.ctaTitle;
          uk.team.ctaText = String(fd.get('x_uk') || '').trim();
          en.team.ctaText = String(fd.get('x_en') || '').trim() || uk.team.ctaText;
          uk.team.ctaPrimary = String(fd.get('b1_uk') || '').trim() || uk.team.ctaPrimary;
          en.team.ctaPrimary = String(fd.get('b1_en') || '').trim() || en.team.ctaPrimary;
          uk.team.ctaSecondary = String(fd.get('b2_uk') || '').trim() || uk.team.ctaSecondary;
          en.team.ctaSecondary = String(fd.get('b2_en') || '').trim() || en.team.ctaSecondary;
        }, 'Оновлено заклик на сторінці команди', 'Updated Team CTA').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openDonateMembershipForm() {
    var dnEn = storeState.en.donate;
    var dnUk = storeState.uk.donate;
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-dmem-form">' +
      pairRow({ id: 'dm_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: dnUk.membershipTitle, valEn: dnEn.membershipTitle, required: true }) +
      pairRow({ id: 'dm_b', nameUk: 'b_uk', nameEn: 'b_en', lblUk: tr('lbl_body_uk'), lblEn: tr('lbl_body_en'), valUk: dnUk.membershipBody, valEn: dnEn.membershipBody, type: 'textarea', required: true }) +
      pairRow({ id: 'dm_s', nameUk: 's_uk', nameEn: 's_en', lblUk: tr('lbl_bullets_uk'), lblEn: tr('lbl_bullets_en'), valUk: (dnUk.membershipSteps || []).join('\n'), valEn: (dnEn.membershipSteps || []).join('\n'), type: 'textarea' }) +
      '</form>';
    var foot = '<button type="submit" form="ham-dmem-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(tr('btn_edit_section'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-dmem-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        commitChange(function (en, uk) {
          uk.donate.membershipTitle = String(fd.get('t_uk') || '').trim();
          en.donate.membershipTitle = String(fd.get('t_en') || '').trim() || uk.donate.membershipTitle;
          uk.donate.membershipBody = String(fd.get('b_uk') || '').trim();
          en.donate.membershipBody = String(fd.get('b_en') || '').trim() || uk.donate.membershipBody;
          var sUk = linesToArray(fd.get('s_uk'));
          var sEn = linesToArray(fd.get('s_en'));
          if (sUk.length) uk.donate.membershipSteps = sUk;
          if (sEn.length) en.donate.membershipSteps = sEn;
        }, 'Оновлено блок членства', 'Updated Membership section').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openContactDirectForm() {
    var ctEn = storeState.en.contact;
    var ctUk = storeState.uk.contact;
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-ctd-form">' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="ctd_em">' + esc(tr('lbl_email_pub')) + '</label></div><input id="ctd_em" name="email" type="text" required value="' + esc(storeState.en.email) + '"></div>' +
      pairRow({ id: 'ctd_loc', nameUk: 'loc_uk', nameEn: 'loc_en', lblUk: tr('lbl_loc_uk'), lblEn: tr('lbl_loc_en'), valUk: ctUk.directLocationValue, valEn: ctEn.directLocationValue }) +
      pairRow({ id: 'ctd_leg', nameUk: 'leg_uk', nameEn: 'leg_en', lblUk: tr('lbl_legal_uk'), lblEn: tr('lbl_legal_en'), valUk: ctUk.directLegalNameValue, valEn: ctEn.directLegalNameValue }) +
      pairRow({ id: 'ctd_reg', nameUk: 'reg_uk', nameEn: 'reg_en', lblUk: tr('lbl_reg_uk'), lblEn: tr('lbl_reg_en'), valUk: ctUk.directStatusValue, valEn: ctEn.directStatusValue }) +
      pairRow({ id: 'ctd_gt', nameUk: 'gt_uk', nameEn: 'gt_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: ctUk.guidanceTitle, valEn: ctEn.guidanceTitle }) +
      pairRow({ id: 'ctd_gl', nameUk: 'gl_uk', nameEn: 'gl_en', lblUk: tr('lbl_bullets_uk'), lblEn: tr('lbl_bullets_en'), valUk: (ctUk.guidanceItems || []).join('\n'), valEn: (ctEn.guidanceItems || []).join('\n'), type: 'textarea' }) +
      '</form>';
    var foot = '<button type="submit" form="ham-ctd-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(tr('btn_edit_direct'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-ctd-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        commitChange(function (en, uk) {
          var em = String(fd.get('email') || '').trim();
          if (em) { en.email = em; uk.email = em; }
          uk.contact.directLocationValue = String(fd.get('loc_uk') || '').trim();
          en.contact.directLocationValue = String(fd.get('loc_en') || '').trim() || uk.contact.directLocationValue;
          uk.contact.directLegalNameValue = String(fd.get('leg_uk') || '').trim();
          en.contact.directLegalNameValue = String(fd.get('leg_en') || '').trim() || uk.contact.directLegalNameValue;
          uk.contact.directStatusValue = String(fd.get('reg_uk') || '').trim();
          en.contact.directStatusValue = String(fd.get('reg_en') || '').trim() || uk.contact.directStatusValue;
          uk.contact.guidanceTitle = String(fd.get('gt_uk') || '').trim();
          en.contact.guidanceTitle = String(fd.get('gt_en') || '').trim() || uk.contact.guidanceTitle;
          var gUk = linesToArray(fd.get('gl_uk'));
          var gEn = linesToArray(fd.get('gl_en'));
          if (gUk.length) uk.contact.guidanceItems = gUk;
          if (gEn.length) en.contact.guidanceItems = gEn;
        }, 'Оновлено прямі контакти', 'Updated direct contact details').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openPolicyForm(editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var pEn = isEdit ? storeState.en.governance.policies[editIdx] : null;
    var pUk = isEdit ? storeState.uk.governance.policies[editIdx] : null;
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-pol-form">' +
      pairRow({ id: 'po_ty', nameUk: 'ty_uk', nameEn: 'ty_en', lblUk: tr('lbl_type_uk'), lblEn: tr('lbl_type_en'), valUk: pUk ? pUk.type : '', valEn: pEn ? pEn.type : '' }) +
      pairRow({ id: 'po_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: pUk ? pUk.title : '', valEn: pEn ? pEn.title : '', required: true }) +
      pairRow({ id: 'po_s', nameUk: 's_uk', nameEn: 's_en', lblUk: tr('lbl_status_uk'), lblEn: tr('lbl_status_en'), valUk: pUk ? pUk.status : '', valEn: pEn ? pEn.status : '', type: 'textarea', required: true }) +
      '</form>';
    var foot = '<button type="submit" form="ham-pol-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_policy'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-pol-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var oUk = { type: String(fd.get('ty_uk') || '').trim(), title: String(fd.get('t_uk') || '').trim(), status: String(fd.get('s_uk') || '').trim() };
        var oEn = { type: String(fd.get('ty_en') || '').trim() || oUk.type, title: String(fd.get('t_en') || '').trim() || oUk.title, status: String(fd.get('s_en') || '').trim() || oUk.status };
        commitChange(function (en, uk) {
          if (isEdit) { en.governance.policies[editIdx] = oEn; uk.governance.policies[editIdx] = oUk; }
          else { en.governance.policies.push(oEn); uk.governance.policies.push(oUk); }
        }, 'Оновлено політику управління', 'Updated governance policy').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openTeamForm(group, editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var pEn = isEdit ? storeState.en.team[group][editIdx] : null;
    var pUk = isEdit ? storeState.uk.team[group][editIdx] : null;

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-team-form">' +
      pairRow({ id: 'tm_n', nameUk: 'n_uk', nameEn: 'n_en', lblUk: tr('lbl_name_uk'), lblEn: tr('lbl_name_en'), valUk: pUk ? pUk.name : '', valEn: pEn ? pEn.name : '', required: true }) +
      pairRow({ id: 'tm_r', nameUk: 'r_uk', nameEn: 'r_en', lblUk: tr('lbl_role_uk'), lblEn: tr('lbl_role_en'), valUk: pUk ? pUk.role : '', valEn: pEn ? pEn.role : '', required: true }) +
      pairRow({ id: 'tm_c', nameUk: 'c_uk', nameEn: 'c_en', lblUk: tr('lbl_creds_uk'), lblEn: tr('lbl_creds_en'), valUk: pUk && pUk.credentials ? pUk.credentials : '', valEn: pEn && pEn.credentials ? pEn.credentials : '' }) +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="tm_ph">' + esc(tr('lbl_portrait_opt')) + '</label></div><input id="tm_ph" type="file" accept="image/jpeg,image/png,image/webp"><p id="tm_ph_info" class="ham-ed-hint"></p></div>' +
      '</form>';
    var foot = '<button type="submit" form="ham-team-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_person'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-team-form');
      var errBox = bd.querySelector('#ham-form-err');
      var phInput = bd.querySelector('#tm_ph');
      var phInfo = bd.querySelector('#tm_ph_info');
      var optImg = null;
      phInput.addEventListener('change', function () {
        var f = phInput.files && phInput.files[0];
        if (!f) return;
        optimizeImageFile(f).then(function (opt) {
          optImg = opt;
          phInfo.textContent = 'OK: ' + opt.width + 'x' + opt.height + 'px (' + opt.sizeKb + ' KB)';
        }).catch(function (e) { errBox.textContent = e.message; errBox.hidden = false; });
      });
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var nUk = String(fd.get('n_uk') || '').trim();
        var nEn = String(fd.get('n_en') || '').trim() || nUk;
        var rUk = String(fd.get('r_uk') || '').trim();
        var rEn = String(fd.get('r_en') || '').trim() || rUk;
        var cUk = String(fd.get('c_uk') || '').trim();
        var cEn = String(fd.get('c_en') || '').trim();

        commitChange(function (en, uk, photos) {
          var img = isEdit ? pEn.image : '';
          if (optImg) {
            img = 'team-' + slugify(nEn, 'person') + '-' + Date.now() + '.jpg';
            photos[img] = optImg.dataUrl;
          }
          var oEn = { name: nEn, role: rEn };
          var oUk = { name: nUk, role: rUk };
          if (cEn) oEn.credentials = cEn;
          if (cUk) oUk.credentials = cUk;
          if (img) { oEn.image = img; oUk.image = img; }
          if (isEdit) { en.team[group][editIdx] = oEn; uk.team[group][editIdx] = oUk; }
          else { en.team[group].push(oEn); uk.team[group].push(oUk); }
        }, (isEdit ? 'Оновлено учасника: ' : 'Додано учасника: ') + nUk, (isEdit ? 'Updated team member: ' : 'Added team member: ') + nEn).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openHistoryForm(editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var hEn = isEdit ? storeState.en.history.entries[editIdx] : null;
    var hUk = isEdit ? storeState.uk.history.entries[editIdx] : null;
    var existingFb = isEdit && hEn && hEn.media ? hEn.media.filter(function (m) { return m.type === 'fb-video'; })[0] : null;

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-hist-form">' +
      pairRow({ id: 'h_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: hUk ? hUk.title : '', valEn: hEn ? hEn.title : '', required: true }) +
      pairRow({ id: 'h_d', nameUk: 'd_uk', nameEn: 'd_en', lblUk: tr('lbl_date_uk'), lblEn: tr('lbl_date_en'), valUk: hUk ? hUk.date : '', valEn: hEn ? hEn.date : '' }) +
      pairRow({ id: 'h_v', nameUk: 'v_uk', nameEn: 'v_en', lblUk: tr('lbl_venue_uk'), lblEn: tr('lbl_venue_en'), valUk: hUk ? hUk.venue : '', valEn: hEn ? hEn.venue : '' }) +
      pairRow({ id: 'h_a', nameUk: 'a_uk', nameEn: 'a_en', lblUk: tr('lbl_att_uk'), lblEn: tr('lbl_att_en'), valUk: hUk ? hUk.attendance : '', valEn: hEn ? hEn.attendance : '' }) +
      pairRow({ id: 'h_s', nameUk: 's_uk', nameEn: 's_en', lblUk: tr('lbl_summary_uk'), lblEn: tr('lbl_summary_en'), valUk: hUk ? hUk.summary : '', valEn: hEn ? hEn.summary : '', type: 'textarea', required: true }) +
      '<div class="ham-ed-grid-2">' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="h_fb_url">' + esc(tr('lbl_fb_url')) + '</label></div><input id="h_fb_url" name="fb_url" type="url" value="' + esc(existingFb ? existingFb.url || '' : '') + '" placeholder="https://www.facebook.com/..."></div>' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="h_fb_asp">' + esc(tr('lbl_fb_aspect')) + '</label></div><select id="h_fb_asp" name="fb_aspect">' +
      '<option value="landscape"' + (existingFb && existingFb.aspect === 'landscape' ? ' selected' : '') + '>' + esc(tr('opt_landscape')) + '</option>' +
      '<option value="portrait"' + (!existingFb || existingFb.aspect !== 'landscape' ? ' selected' : '') + '>' + esc(tr('opt_portrait')) + '</option>' +
      '</select></div></div>' +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="h_ph">' + esc(tr('lbl_photo_opt')) + '</label></div><input id="h_ph" type="file" accept="image/jpeg,image/png,image/webp"><p id="h_ph_info" class="ham-ed-hint"></p></div>' +
      '</form>';
    var foot = '<button type="submit" form="ham-hist-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_milestone'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-hist-form');
      var errBox = bd.querySelector('#ham-form-err');
      var phInput = bd.querySelector('#h_ph');
      var phInfo = bd.querySelector('#h_ph_info');
      var optImg = null;
      phInput.addEventListener('change', function () {
        var f = phInput.files && phInput.files[0];
        if (!f) return;
        optimizeImageFile(f).then(function (opt) {
          optImg = opt;
          phInfo.textContent = 'OK: ' + opt.width + 'x' + opt.height + 'px (' + opt.sizeKb + ' KB)';
        }).catch(function (e) { errBox.textContent = e.message; errBox.hidden = false; });
      });

      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var tUk = String(fd.get('t_uk') || '').trim();
        var tEn = String(fd.get('t_en') || '').trim() || tUk;
        var fbUrl = String(fd.get('fb_url') || '').trim();
        var fbAsp = String(fd.get('fb_aspect') || 'portrait') === 'landscape' ? 'landscape' : 'portrait';
        commitChange(function (en, uk, photos) {
          var id = isEdit ? hEn.id : slugify(tEn, 'milestone');
          var mEn = isEdit ? deepClone(hEn.media || []) : [];
          var mUk = isEdit ? deepClone(hUk.media || []) : [];
          var nextLayout = isEdit ? hEn.mediaLayout : 'document-single';
          var uploadedName = '';
          if (optImg) {
            uploadedName = 'history-' + id + '-' + Date.now() + '.jpg';
            photos[uploadedName] = optImg.dataUrl;
          }
          if (fbUrl) {
            var idxFbEn = -1;
            for (var fi = 0; fi < mEn.length; fi++) { if (mEn[fi].type === 'fb-video') { idxFbEn = fi; break; } }
            var posterFile = uploadedName || (idxFbEn >= 0 && mEn[idxFbEn].poster) || 'history-banner.jpg';
            var fbObjEn = { type: 'fb-video', url: fbUrl, shareUrl: fbUrl, aspect: fbAsp, poster: posterFile, posterAlt: tEn, caption: idxFbEn >= 0 && mEn[idxFbEn].caption ? mEn[idxFbEn].caption : tEn };
            var fbObjUk = { type: 'fb-video', url: fbUrl, shareUrl: fbUrl, aspect: fbAsp, poster: posterFile, posterAlt: tUk, caption: idxFbEn >= 0 && mUk[idxFbEn] && mUk[idxFbEn].caption ? mUk[idxFbEn].caption : tUk };
            if (idxFbEn >= 0) { mEn[idxFbEn] = fbObjEn; mUk[idxFbEn] = fbObjUk; }
            else { mEn.push(fbObjEn); mUk.push(fbObjUk); }
            nextLayout = fbAsp === 'landscape' ? 'fb-landscape' : 'fb-portrait';
          } else if (uploadedName) {
            mEn.push({ type: 'image', src: uploadedName, width: optImg.width, height: optImg.height, alt: tEn, caption: tEn });
            mUk.push({ type: 'image', src: uploadedName, width: optImg.width, height: optImg.height, alt: tUk, caption: tUk });
          }
          var oEn = { id: id, title: tEn, date: String(fd.get('d_en') || '') || String(fd.get('d_uk') || ''), venue: String(fd.get('v_en') || '') || String(fd.get('v_uk') || ''), attendance: String(fd.get('a_en') || '') || String(fd.get('a_uk') || ''), summary: String(fd.get('s_en') || '') || String(fd.get('s_uk') || ''), mediaLayout: nextLayout, media: mEn };
          var oUk = { id: id, title: tUk, date: String(fd.get('d_uk') || ''), venue: String(fd.get('v_uk') || ''), attendance: String(fd.get('a_uk') || ''), summary: String(fd.get('s_uk') || ''), mediaLayout: nextLayout, media: mUk };
          if (isEdit) { en.history.entries[editIdx] = oEn; uk.history.entries[editIdx] = oUk; }
          else { en.history.entries.push(oEn); uk.history.entries.push(oUk); }
        }, (isEdit ? 'Оновлено віху: ' : 'Додано віху: ') + tUk, (isEdit ? 'Updated milestone: ' : 'Added milestone: ') + tEn).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openWbMemberForm(editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var listEn = storeState.en.whiteBird.committeeMembers || [];
    var listUk = storeState.uk.whiteBird.committeeMembers || [];
    var pEn = isEdit ? listEn[editIdx] : null;
    var pUk = isEdit ? listUk[editIdx] : null;

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-wbm-form">' +
      pairRow({ id: 'wbm_n', nameUk: 'n_uk', nameEn: 'n_en', lblUk: tr('lbl_name_uk'), lblEn: tr('lbl_name_en'), valUk: pUk ? pUk.name : '', valEn: pEn ? pEn.name : '', required: true }) +
      pairRow({ id: 'wbm_r', nameUk: 'r_uk', nameEn: 'r_en', lblUk: tr('lbl_role_uk'), lblEn: tr('lbl_role_en'), valUk: pUk ? pUk.role : '', valEn: pEn ? pEn.role : '', required: true }) +
      pairRow({ id: 'wbm_c', nameUk: 'c_uk', nameEn: 'c_en', lblUk: tr('lbl_bio_uk'), lblEn: tr('lbl_bio_en'), valUk: pUk ? pUk.credentials || '' : '', valEn: pEn ? pEn.credentials || '' : '', type: 'textarea' }) +
      '<div class="ham-ed-field"><div class="ham-ed-field__head"><label for="wbm_ph">' + esc(tr('lbl_portrait_opt')) + '</label></div><input id="wbm_ph" type="file" accept="image/jpeg,image/png,image/webp"><p id="wbm_ph_info" class="ham-ed-hint"></p></div>' +
      '</form>';
    var foot = '<button type="submit" form="ham-wbm-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_member'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-wbm-form');
      var errBox = bd.querySelector('#ham-form-err');
      var phInput = bd.querySelector('#wbm_ph');
      var phInfo = bd.querySelector('#wbm_ph_info');
      var optImg = null;
      phInput.addEventListener('change', function () {
        var f = phInput.files && phInput.files[0];
        if (!f) return;
        optimizeImageFile(f).then(function (opt) {
          optImg = opt;
          phInfo.textContent = 'OK: ' + opt.width + 'x' + opt.height + 'px (' + opt.sizeKb + ' KB)';
        }).catch(function (e) { errBox.textContent = e.message; errBox.hidden = false; });
      });
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var nUk = String(fd.get('n_uk') || '').trim();
        var nEn = String(fd.get('n_en') || '').trim() || nUk;
        var rUk = String(fd.get('r_uk') || '').trim();
        var rEn = String(fd.get('r_en') || '').trim() || rUk;
        var cUk = String(fd.get('c_uk') || '').trim();
        var cEn = String(fd.get('c_en') || '').trim() || cUk;
        commitChange(function (en, uk, photos) {
          en.whiteBird.committeeMembers = en.whiteBird.committeeMembers || [];
          uk.whiteBird.committeeMembers = uk.whiteBird.committeeMembers || [];
          var img = isEdit && pEn ? pEn.image : '';
          if (optImg) {
            img = 'wb-committee-' + slugify(nEn, 'member') + '-' + Date.now() + '.jpg';
            photos[img] = optImg.dataUrl;
          }
          var oEn = { name: nEn, role: rEn };
          var oUk = { name: nUk, role: rUk };
          if (cEn) oEn.credentials = cEn;
          if (cUk) oUk.credentials = cUk;
          if (img) { oEn.image = img; oUk.image = img; }
          if (isEdit) { en.whiteBird.committeeMembers[editIdx] = oEn; uk.whiteBird.committeeMembers[editIdx] = oUk; }
          else { en.whiteBird.committeeMembers.push(oEn); uk.whiteBird.committeeMembers.push(oUk); }
        }, (isEdit ? 'Оновлено члена комітету: ' : 'Додано члена комітету: ') + nUk, (isEdit ? 'Updated committee member: ' : 'Added committee member: ') + nEn).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openWbWorkForm(editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var listEn = storeState.en.whiteBird.works || [];
    var listUk = storeState.uk.whiteBird.works || [];
    var wEn = isEdit ? listEn[editIdx] : null;
    var wUk = isEdit ? listUk[editIdx] : null;

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-wbw-form">' +
      pairRow({ id: 'wbw_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: wUk ? wUk.title : '', valEn: wEn ? wEn.title : '', required: true }) +
      pairRow({ id: 'wbw_a', nameUk: 'a_uk', nameEn: 'a_en', lblUk: tr('lbl_author_uk'), lblEn: tr('lbl_author_en'), valUk: wUk ? wUk.author || '' : '', valEn: wEn ? wEn.author || '' : '', required: true }) +
      pairRow({ id: 'wbw_g', nameUk: 'g_uk', nameEn: 'g_en', lblUk: tr('lbl_genre_uk'), lblEn: tr('lbl_genre_en'), valUk: wUk ? wUk.genre || '' : '', valEn: wEn ? wEn.genre || '' : '' }) +
      pairRow({ id: 'wbw_x', nameUk: 'x_uk', nameEn: 'x_en', lblUk: tr('lbl_work_text_uk'), lblEn: tr('lbl_work_text_en'), valUk: wUk ? wUk.text || '' : '', valEn: wEn ? wEn.text || '' : '', type: 'textarea', required: true }) +
      '</form>';
    var foot = '<button type="submit" form="ham-wbw-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_work'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-wbw-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var tUk = String(fd.get('t_uk') || '').trim();
        var tEn = String(fd.get('t_en') || '').trim() || tUk;
        var aUk = String(fd.get('a_uk') || '').trim();
        var aEn = String(fd.get('a_en') || '').trim() || aUk;
        var gUk = String(fd.get('g_uk') || '').trim();
        var gEn = String(fd.get('g_en') || '').trim() || gUk;
        var xUk = String(fd.get('x_uk') || '').trim();
        var xEn = String(fd.get('x_en') || '').trim() || xUk;
        commitChange(function (en, uk) {
          en.whiteBird.works = en.whiteBird.works || [];
          uk.whiteBird.works = uk.whiteBird.works || [];
          var oUk = { title: tUk, author: aUk, genre: gUk, text: xUk };
          var oEn = { title: tEn, author: aEn, genre: gEn, text: xEn };
          if (isEdit) { en.whiteBird.works[editIdx] = oEn; uk.whiteBird.works[editIdx] = oUk; }
          else { en.whiteBird.works.push(oEn); uk.whiteBird.works.push(oUk); }
        }, (isEdit ? 'Оновлено твір: ' : 'Додано твір: ') + tUk, (isEdit ? 'Updated work: ' : 'Added work: ') + tEn).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function getSimpleCollection(root, col) {
    if (col === 'digest') return root.digest.rubrics;
    if (col === 'white_bird') return root.whiteBird.pillars;
    if (col === 'about_evidence') return root.about.evidenceCards;
    if (col === 'volunteer_steps') return root.volunteer.steps;
    if (col === 'donate_funds') return root.donate.funds;
    if (col === 'gov_objects') return root.governance.objectsList;
    if (col === 'gov_notices') return root.governance.legalNotices;
    return null;
  }

  function openSimpleCardForm(col, editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var listEn = getSimpleCollection(storeState.en, col);
    var listUk = getSimpleCollection(storeState.uk, col);
    if (!listEn || !listUk) return;
    var iEn = isEdit ? listEn[editIdx] : null;
    var iUk = isEdit ? listUk[editIdx] : null;

    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-simp-form">' +
      pairRow({ id: 'sm_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: iUk ? iUk.title : '', valEn: iEn ? iEn.title : '', required: true }) +
      pairRow({ id: 'sm_x', nameUk: 'x_uk', nameEn: 'x_en', lblUk: tr('lbl_summary_uk'), lblEn: tr('lbl_summary_en'), valUk: iUk ? iUk.text : '', valEn: iEn ? iEn.text : '', type: 'textarea', required: true }) +
      '</form>';
    var foot = '<button type="submit" form="ham-simp-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';

    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_card'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-simp-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var oUk = { title: String(fd.get('t_uk') || '').trim(), text: String(fd.get('x_uk') || '').trim() };
        var oEn = { title: String(fd.get('t_en') || '').trim() || oUk.title, text: String(fd.get('x_en') || '').trim() || oUk.text };
        commitChange(function (en, uk) {
          var tEn = getSimpleCollection(en, col);
          var tUk = getSimpleCollection(uk, col);
          if (isEdit) { tEn[editIdx] = oEn; tUk[editIdx] = oUk; }
          else { tEn.push(oEn); tUk.push(oUk); }
        }, 'Оновлено: ' + oUk.title, 'Updated: ' + oEn.title).then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openRoleForm(editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var rEn = isEdit ? storeState.en.volunteer.roles[editIdx] : null;
    var rUk = isEdit ? storeState.uk.volunteer.roles[editIdx] : null;
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-role-form">' +
      pairRow({ id: 'rl_t', nameUk: 't_uk', nameEn: 't_en', lblUk: tr('lbl_title_uk'), lblEn: tr('lbl_title_en'), valUk: rUk ? rUk.title : '', valEn: rEn ? rEn.title : '', required: true }) +
      pairRow({ id: 'rl_h', nameUk: 'h_uk', nameEn: 'h_en', lblUk: tr('lbl_hours_uk'), lblEn: tr('lbl_hours_en'), valUk: rUk ? rUk.hours : '2-4 год/міс', valEn: rEn ? rEn.hours : '2-4 hrs/month' }) +
      pairRow({ id: 'rl_x', nameUk: 'x_uk', nameEn: 'x_en', lblUk: tr('lbl_summary_uk'), lblEn: tr('lbl_summary_en'), valUk: rUk ? rUk.text : '', valEn: rEn ? rEn.text : '', type: 'textarea', required: true }) +
      '</form>';
    var foot = '<button type="submit" form="ham-role-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';
    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_role'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-role-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var oUk = { title: String(fd.get('t_uk') || '').trim(), hours: String(fd.get('h_uk') || '').trim(), text: String(fd.get('x_uk') || '').trim() };
        var oEn = { title: String(fd.get('t_en') || '').trim() || oUk.title, hours: String(fd.get('h_en') || '').trim() || oUk.hours, text: String(fd.get('x_en') || '').trim() || oUk.text };
        commitChange(function (en, uk) {
          if (isEdit) { en.volunteer.roles[editIdx] = oEn; uk.volunteer.roles[editIdx] = oUk; }
          else { en.volunteer.roles.push(oEn); uk.volunteer.roles.push(oUk); }
        }, 'Оновлено роль волонтера', 'Updated volunteer role').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  function openFaqForm(editIdx) {
    var isEdit = typeof editIdx === 'number' && editIdx >= 0;
    var fEn = isEdit ? storeState.en.volunteer.faqs[editIdx] : null;
    var fUk = isEdit ? storeState.uk.volunteer.faqs[editIdx] : null;
    var body =
      '<div id="ham-form-err" class="ham-ed-alert ham-ed-alert--err" hidden></div>' +
      '<form id="ham-faq-form">' +
      pairRow({ id: 'fq_q', nameUk: 'q_uk', nameEn: 'q_en', lblUk: tr('lbl_q_uk'), lblEn: tr('lbl_q_en'), valUk: fUk ? fUk.q : '', valEn: fEn ? fEn.q : '', required: true }) +
      pairRow({ id: 'fq_a', nameUk: 'a_uk', nameEn: 'a_en', lblUk: tr('lbl_a_uk'), lblEn: tr('lbl_a_en'), valUk: fUk ? fUk.a : '', valEn: fEn ? fEn.a : '', type: 'textarea', required: true }) +
      '</form>';
    var foot = '<button type="submit" form="ham-faq-form" class="ham-ed-btn ham-ed-btn--primary ham-ed-btn--lg">' + esc(tr('btn_save')) + '</button><button type="button" class="ham-ed-btn ham-ed-btn--lg" data-ed-act="close-modal">' + esc(tr('btn_cancel')) + '</button>';
    openDrawer(isEdit ? tr('btn_edit') : tr('btn_add_faq'), body, foot, function (bd) {
      var form = bd.querySelector('#ham-faq-form');
      var errBox = bd.querySelector('#ham-form-err');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var oUk = { q: String(fd.get('q_uk') || '').trim(), a: String(fd.get('a_uk') || '').trim() };
        var oEn = { q: String(fd.get('q_en') || '').trim() || oUk.q, a: String(fd.get('a_en') || '').trim() || oUk.a };
        commitChange(function (en, uk) {
          if (isEdit) { en.volunteer.faqs[editIdx] = oEn; uk.volunteer.faqs[editIdx] = oUk; }
          else { en.volunteer.faqs.push(oEn); uk.volunteer.faqs.push(oUk); }
        }, 'Оновлено FAQ', 'Updated FAQ').then(function (res) {
          if (!res.ok) { errBox.textContent = res.error; errBox.hidden = false; return; }
          dirtyForm = false;
          closeActiveModal(true);
        });
      });
    });
  }

  // --------------------------------------------------------------------------
  // Drawer 5: Enquiries, Revisions & 60-Second Help
  // --------------------------------------------------------------------------
  function openEnquiriesDrawer(filterStatus) {
    var st = filterStatus || 'all';
    var all = storeState.enquiries || [];
    var filtered = all.filter(function (e) { return st === 'all' || e.status === st; });

    var tabs = [
      { k: 'all', l: tr('enq_all') + ' (' + all.length + ')' },
      { k: 'new', l: tr('enq_new') + ' (' + all.filter(function (x) { return x.status === 'new'; }).length + ')' },
      { k: 'in_progress', l: tr('enq_progress') + ' (' + all.filter(function (x) { return x.status === 'in_progress'; }).length + ')' },
      { k: 'closed', l: tr('enq_closed') + ' (' + all.filter(function (x) { return x.status === 'closed'; }).length + ')' }
    ].map(function (t) {
      return '<button type="button" class="ham-ed-tab' + (t.k === st ? ' is-active' : '') + '" data-ed-act="open-drawer" data-drawer="enquiries" data-status="' + t.k + '">' + esc(t.l) + '</button>';
    }).join('');

    var rows = filtered.length
      ? '<div class="ham-ed-rows">' +
        filtered.map(function (e) {
          return (
            '<div class="ham-ed-row"><div class="ham-ed-row__main"><div>' +
            '<p class="ham-ed-row__title">' + esc(e.full_name) + ' <span class="ham-ed-pill">' + esc(e.route_type) + '</span> <span class="ham-ed-pill">' + esc(e.status) + '</span></p>' +
            '<p class="ham-ed-row__meta"><a href="mailto:' + esc(e.email) + '">' + esc(e.email) + '</a> | ' + esc(String(e.createdAt || '').slice(0, 16).replace('T', ' ')) + '</p>' +
            '<p style="margin:0.35rem 0 0;font-size:14px;">' + esc(e.message) + '</p></div></div>' +
            '<div class="ham-ed-row__actions">' +
            (e.status !== 'in_progress' ? '<button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="enq-status" data-id="' + e.id + '" data-st="in_progress" data-filter="' + st + '">' + esc(tr('enq_mark_prog')) + '</button>' : '') +
            (e.status !== 'closed' ? '<button type="button" class="ham-ed-btn ham-ed-btn--sm ham-ed-btn--primary" data-ed-act="enq-status" data-id="' + e.id + '" data-st="closed" data-filter="' + st + '">' + esc(tr('enq_mark_done')) + '</button>' : '') +
            '</div></div>'
          );
        }).join('') + '</div>'
      : '<p class="ham-ed-hint">' + esc(tr('enq_empty')) + '</p>';

    openDrawer(tr('nav_enquiries'), '<div class="ham-ed-tabs">' + tabs + '</div>' + rows, '');
  }

  function openRevisionsDrawer() {
    var revs = storeState.revisions || [];
    var rows = revs.length
      ? '<div class="ham-ed-rows">' +
        revs.map(function (r) {
          var sum = uiLang === 'en' ? r.summaryEn : r.summaryUk;
          return (
            '<div class="ham-ed-row"><div class="ham-ed-row__main"><div>' +
            '<p class="ham-ed-row__title">' + esc(sum) + '</p>' +
            '<p class="ham-ed-row__meta">' + esc(String(r.createdAt || '').slice(0, 19).replace('T', ' ')) + '</p></div></div>' +
            '<div class="ham-ed-row__actions"><button type="button" class="ham-ed-btn ham-ed-btn--sm" data-ed-act="undo-rev" data-rev="' + r.id + '">' + esc(tr('btn_undo')) + '</button></div></div>'
          );
        }).join('') + '</div>'
      : '<p class="ham-ed-hint">' + esc(tr('no_revs')) + '</p>';
    openDrawer(tr('btn_revisions'), rows, '');
  }

  function openHelpDrawer() {
    var guides = tr('help_guides') || [];
    var cards = guides.map(function (g) {
      var steps = (g.steps || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
      return '<article class="ham-ed-help-card" data-ham-help-card><h3>' + esc(g.title) + '</h3><ol>' + steps + '</ol></article>';
    }).join('');
    openDrawer(tr('help_title'), '<div class="ham-ed-field"><input type="search" id="ham-help-search" placeholder="' + esc(tr('help_search')) + '"></div>' + cards, '', function (bd) {
      var s = bd.querySelector('#ham-help-search');
      var items = bd.querySelectorAll('[data-ham-help-card]');
      s.addEventListener('input', function () {
        var q = String(s.value || '').trim().toLowerCase();
        items.forEach(function (el) { el.hidden = q !== '' && (el.textContent || '').toLowerCase().indexOf(q) === -1; });
      });
    });
  }

  // --------------------------------------------------------------------------
  // List & Event Quick Mutations
  // --------------------------------------------------------------------------
  function swapArr(arr, idx, delta) {
    var target = idx + delta;
    if (!arr || idx < 0 || target < 0 || idx >= arr.length || target >= arr.length) return;
    var tmp = arr[idx];
    arr[idx] = arr[target];
    arr[target] = tmp;
  }

  function handleEventOp(idx, op) {
    if (op === 'delete' && !window.confirm(tr('confirm_delete'))) return;
    commitChange(function (en, uk) {
      var eList = en.eventsPage.events;
      var uList = uk.eventsPage.events;
      if (!eList[idx] || !uList[idx]) return;
      if (op === 'archive') { eList[idx].section = 'archive'; uList[idx].section = 'archive'; eList[idx].showOnHome = false; uList[idx].showOnHome = false; }
      else if (op === 'unarchive') { eList[idx].section = 'upcoming'; uList[idx].section = 'upcoming'; }
      else if (op === 'toggle_home') { var next = !eList[idx].showOnHome; eList[idx].showOnHome = next; uList[idx].showOnHome = next; }
      else if (op === 'toggle_hide') { var h = !eList[idx].hidden; eList[idx].hidden = h; uList[idx].hidden = h; }
      else if (op === 'up') { swapArr(eList, idx, -1); swapArr(uList, idx, -1); }
      else if (op === 'down') { swapArr(eList, idx, 1); swapArr(uList, idx, 1); }
      else if (op === 'delete') { eList.splice(idx, 1); uList.splice(idx, 1); }
    }, 'Оновлено список подій (' + op + ')', 'Updated events list (' + op + ')');
  }

  function handleListOp(col, idx, op, reopenHubTab) {
    if (op === 'delete' && !window.confirm(tr('confirm_delete'))) return;
    function getList(root) {
      if (col === 'projects') return root.projects;
      if (col === 'activities') return root.activities;
      if (col === 'history') return root.history.entries;
      if (col === 'trustees') return root.team.trustees;
      if (col === 'keyPeople') return root.team.keyPeople;
      if (col === 'volunteer_roles') return root.volunteer.roles;
      if (col === 'volunteer_faqs') return root.volunteer.faqs;
      if (col === 'gov_policies') return root.governance.policies;
      if (col === 'wb_committee') return root.whiteBird.committeeMembers;
      if (col === 'wb_works') return root.whiteBird.works;
      return getSimpleCollection(root, col);
    }
    commitChange(function (en, uk) {
      var lEn = getList(en);
      var lUk = getList(uk);
      if (!lEn || !lUk || !lEn[idx]) return;
      if (op === 'up') { swapArr(lEn, idx, -1); swapArr(lUk, idx, -1); }
      else if (op === 'down') { swapArr(lEn, idx, 1); swapArr(lUk, idx, 1); }
      else if (op === 'toggle_hide') { var h = !lEn[idx].hidden; lEn[idx].hidden = h; lUk[idx].hidden = h; }
      else if (op === 'delete') { lEn.splice(idx, 1); lUk.splice(idx, 1); }
    }, 'Оновлено розділ: ' + col, 'Updated section: ' + col).then(function () {
      if (reopenHubTab) openProjectsHubDrawer(reopenHubTab);
    });
  }

  // --------------------------------------------------------------------------
  // Global Event Delegation & Bootstrap
  // --------------------------------------------------------------------------
  function handleDelegatedClick(ev) {
    var copyBtn = ev.target.closest ? ev.target.closest('[data-copy-from]') : null;
    if (copyBtn) {
      var src = document.getElementById(copyBtn.getAttribute('data-copy-from'));
      var dst = document.getElementById(copyBtn.getAttribute('data-copy-to'));
      if (src && dst) { dst.value = src.value; dirtyForm = true; dst.focus(); }
      return;
    }

    var trigger = ev.target.closest ? ev.target.closest('[data-admin-trigger]') : null;
    if (trigger) {
      ev.preventDefault();
      if (editorActive) openOverviewDrawer();
      else openPasswordModal();
      return;
    }

    var actBtn = ev.target.closest ? ev.target.closest('[data-ed-act]') : null;
    if (!actBtn) return;

    var act = actBtn.getAttribute('data-ed-act');
    if (act === 'toggle-mob-menu') {
      var panel = barEl && barEl.querySelector('#ham-ed-mob-panel');
      if (panel) {
        var isOpen = panel.classList.toggle('is-open');
        actBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      }
    } else if (act === 'close-modal') {
      closeActiveModal(false);
    } else if (act === 'dismiss-toast') {
      if (toastEl) toastEl.hidden = true;
    } else if (act === 'exit-editor') {
      deactivateEditorMode();
    } else if (act === 'switch-ui-lang') {
      uiLang = uiLang === 'uk' ? 'en' : 'uk';
      try { sessionStorage.setItem(UI_LANG_KEY, uiLang); } catch (e) {}
      mountEditorBar();
      renderCurrentPage();
    } else if (act === 'open-drawer') {
      var dName = actBtn.getAttribute('data-drawer');
      if (dName === 'overview') openOverviewDrawer();
      else if (dName === 'projects') openProjectsHubDrawer(actBtn.getAttribute('data-tab') || 'projects');
      else if (dName === 'pages') openPagesDrawer(actBtn.getAttribute('data-page') || pageKey, actBtn.getAttribute('data-focus') || '');
      else if (dName === 'enquiries') openEnquiriesDrawer(actBtn.getAttribute('data-status') || 'all');
      else if (dName === 'revisions') openRevisionsDrawer();
      else if (dName === 'help') openHelpDrawer();
    } else if (act === 'edit-page') {
      openPagesDrawer(actBtn.getAttribute('data-page') || pageKey);
    } else if (act === 'add-event') {
      openEventForm(-1);
    } else if (act === 'edit-event') {
      openEventForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'event-op') {
      handleEventOp(parseInt(actBtn.getAttribute('data-idx'), 10), actBtn.getAttribute('data-op'));
    } else if (act === 'add-project') {
      openProjectForm(-1);
    } else if (act === 'edit-project') {
      openProjectForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'edit-activity') {
      openActivityForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'edit-pathway') {
      openLinkCardForm('pathway', parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'edit-spotlight') {
      openLinkCardForm('spotlight', parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'edit-about-who') {
      openAboutWhoForm();
    } else if (act === 'edit-digest-welcome') {
      openParagraphSectionForm('digest');
    } else if (act === 'edit-wb-overview') {
      openParagraphSectionForm('white-bird');
    } else if (act === 'edit-team-cta') {
      openTeamCtaForm();
    } else if (act === 'edit-donate-membership') {
      openDonateMembershipForm();
    } else if (act === 'edit-contact-direct') {
      openContactDirectForm();
    } else if (act === 'add-policy') {
      openPolicyForm(-1);
    } else if (act === 'edit-policy') {
      openPolicyForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'add-team') {
      openTeamForm(actBtn.getAttribute('data-group') || 'keyPeople', -1);
    } else if (act === 'edit-team') {
      openTeamForm(actBtn.getAttribute('data-group') || 'keyPeople', parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'team-photo') {
      var grp = actBtn.getAttribute('data-group') || 'keyPeople';
      var tIdx = parseInt(actBtn.getAttribute('data-idx'), 10);
      var existingImg = storeState.en.team[grp] && storeState.en.team[grp][tIdx] ? storeState.en.team[grp][tIdx].image : '';
      openReplacePhotoModal(existingImg || '', { group: grp, idx: tIdx });
    } else if (act === 'add-history') {
      openHistoryForm(-1);
    } else if (act === 'edit-history') {
      openHistoryForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'add-wb-member') {
      openWbMemberForm(-1);
    } else if (act === 'edit-wb-member') {
      openWbMemberForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'wb-member-photo') {
      var mIdx = parseInt(actBtn.getAttribute('data-idx'), 10);
      var mImg = storeState.en.whiteBird.committeeMembers && storeState.en.whiteBird.committeeMembers[mIdx] ? storeState.en.whiteBird.committeeMembers[mIdx].image : '';
      openReplacePhotoModal(mImg || '', { scope: 'wb_committee', idx: mIdx });
    } else if (act === 'add-wb-work') {
      openWbWorkForm(-1);
    } else if (act === 'edit-wb-work') {
      openWbWorkForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'add-simple') {
      openSimpleCardForm(actBtn.getAttribute('data-col') || 'digest', -1);
    } else if (act === 'edit-simple') {
      openSimpleCardForm(actBtn.getAttribute('data-col') || 'digest', parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'add-role') {
      openRoleForm(-1);
    } else if (act === 'edit-role') {
      openRoleForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'add-faq') {
      openFaqForm(-1);
    } else if (act === 'edit-faq') {
      openFaqForm(parseInt(actBtn.getAttribute('data-idx'), 10));
    } else if (act === 'list-op') {
      handleListOp(actBtn.getAttribute('data-col'), parseInt(actBtn.getAttribute('data-idx'), 10), actBtn.getAttribute('data-op'), actBtn.getAttribute('data-reopen-hub'));
    } else if (act === 'replace-photo') {
      openReplacePhotoModal(actBtn.getAttribute('data-file'), null);
    } else if (act === 'undo-rev') {
      restoreRevision(parseInt(actBtn.getAttribute('data-rev'), 10)).then(function () { closeActiveModal(true); });
    } else if (act === 'unlock-guardrail') {
      if (window.confirm(tr('guardrail_confirm'))) {
        guardrailUnlocked = true;
        try { sessionStorage.setItem(GUARDRAIL_KEY, '1'); } catch (e) {}
        renderCurrentPage();
        showUndoToast(tr('guardrail_unlocked_msg'), null);
        var rp = actBtn.getAttribute('data-reopen-page');
        if (rp) openPagesDrawer(rp);
      }
    } else if (act === 'enq-status') {
      var id = parseInt(actBtn.getAttribute('data-id'), 10);
      var nextSt = actBtn.getAttribute('data-st');
      var filter = actBtn.getAttribute('data-filter') || 'all';
      (storeState.enquiries || []).forEach(function (e) { if (e.id === id) e.status = nextSt; });
      dbSet('cms_state', storeState).then(function () { mountEditorBar(); openEnquiriesDrawer(filter); });
    } else if (act === 'export-json') {
      var payload = { exportedAt: new Date().toISOString(), en: storeState.en, uk: storeState.uk, photos: storeState.photos || {}, enquiries: storeState.enquiries || [] };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'ukrham-christmas-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      showUndoToast(tr('export_done'), null);
    } else if (act === 'reset-site') {
      if (!window.confirm(tr('reset_confirm'))) return;
      dbClearAll().then(function () {
        try { localStorage.removeItem(HAS_EDITS_KEY); } catch (e) {}
        window.location.reload();
      });
    }
  }

  function init() {
    mainEl = document.getElementById('main-content');
    if (!mainEl) return;
    pageKey = mainEl.getAttribute('data-ham-page') || 'home';
    siteLang = mainEl.getAttribute('data-ham-lang') || 'en';
    rootRel = mainEl.getAttribute('data-ham-root') || '../';
    dataVer = mainEl.getAttribute('data-data-ver') || '1';

    try {
      var savedLang = sessionStorage.getItem(UI_LANG_KEY);
      uiLang = savedLang === 'uk' || savedLang === 'en' ? savedLang : siteLang === 'uk' ? 'uk' : 'en';
      guardrailUnlocked = sessionStorage.getItem(GUARDRAIL_KEY) === '1';
    } catch (e) {
      uiLang = siteLang === 'uk' ? 'uk' : 'en';
    }

    document.addEventListener('click', handleDelegatedClick);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && activeBackdrop) closeActiveModal(false); });
    window.addEventListener('resize', syncTopBarHeight);
    window.addEventListener('beforeunload', function (ev) { if (!dirtyForm) return; ev.preventDefault(); ev.returnValue = ''; });

    window.addEventListener('ukrham:enquiry', function (ev) {
      var detail = ev.detail || {};
      ensureStateLoaded().then(function () {
        storeState.enquiries = storeState.enquiries || [];
        storeState.enquiries.unshift({
          id: Date.now(),
          route_type: detail.route_type || 'General',
          full_name: detail.full_name || '',
          email: detail.email || '',
          message: detail.message || '',
          lang: detail.lang || siteLang,
          status: 'new',
          createdAt: new Date().toISOString()
        });
        try { localStorage.setItem(HAS_EDITS_KEY, '1'); } catch (e) {}
        dbSet('cms_state', storeState).then(function () { if (editorActive) mountEditorBar(); });
      });
    });

    var unlocked = false;
    var hasEdits = false;
    try {
      unlocked = sessionStorage.getItem(SESSION_KEY) === '1';
      hasEdits = localStorage.getItem(HAS_EDITS_KEY) === '1';
    } catch (e) {}

    if (unlocked) activateEditorMode();
    else if (hasEdits) ensureStateLoaded().then(renderCurrentPage);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
