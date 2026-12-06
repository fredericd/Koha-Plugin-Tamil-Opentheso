  (function( jQuery, undefined ) {

  const ot = {};

function pageCatalogUpdate() {
  ot.selection = {};
  // On charge les éléments externes
  $('head').append('<link rel="stylesheet" type="text/css" href="/api/v1/contrib/opentheso/static/opentheso.css">');

  const c = ot.c;
  const {fields, pertag} = c;
  const tags = fields.map(field => field.tag);

  // Récupération des arks
  let arks = {};
  let regex = fields.map(field => `tag_${field.tag}_subfield_${field.ark}`).join('|');
  regex = new RegExp(regex);
  $('.input_marceditor').each(function(){
    const id = this.id;
    if ( ! id.match(regex) ) { return; }
    const tag = id.substr(4,3);
    const ark = $(this).attr("value");
    if (ark.indexOf('/') > -1) {
      arks[tag] ??= [];
      arks[tag].push(ark);
    }
  });

  // Affichage du widget de catalogage Opentheso
  // Koha >= 24.05 : la barre d'onglets est .toolbar-tabs-container ul.nav-tabs,
  // les onglets Bootstrap 5 utilisent href="#tabNNXX_panel" + data-bs-toggle
  let $navTabs = $('.toolbar-tabs-container ul.nav-tabs');
  if (!$navTabs.length) {
    $('.toolbar-tabs-container').prepend('<ul class="nav nav-tabs" role="tablist"></ul>');
    $navTabs = $('.toolbar-tabs-container ul.nav-tabs');
  }
  $navTabs.append(`
    <li class="nav-item" role="presentation">
      <a class="nav-link" id="opentheso-tab" href="#tab99XX_panel" data-tabname="tab99XX" aria-controls="tab99XX_panel" role="tab" data-toggle="tab" data-bs-toggle="tab" data-target="#tab99XX_panel" data-bs-target="#tab99XX_panel">Opentheso</a>
    </li>`);
  $("#opentheso-tab").click((e) => {
    e.preventDefault();
    selectTab(e.currentTarget.hash);
  });
  const options = fields.map(f => `<option value="${f.tag}">${f.name}</option>`).join("\n");
  $('#addbibliotabs .tab-content').append(`
    <div id="tab99XX_panel" role="tabpanel" aria-labelledby="opentheso-tab" class="tab-pane">
      <div id="idxOpentheso">
        <div class="content">
          <div class="searchsection">
            <select name="selectedOpentheso" id="selectedOpentheso">
              ${options}
            </select>
            <input class="search" type="text" text="Indexation" placeholder="Rechercher un terme" size="100" />
            <span class="ToutesLanguesOpenthesoSpan">
              <input type="checkbox" name="ToutesLanguesOpentheso" id="ToutesLanguesOpentheso">Toutes les langues
            </span>
            <div class="result"></div>
          </div>
          <div class="separation">
            <h1>Termes d'Opentheso utilisés dans la notice</h1>
          </div>
          <div class="selection" ></div>
        </div>
      </div>
    </div>
  `);
  $("a[href='#tab1XX_panel']").click();
  $("a[href='#tab0XX_panel']").click();

  // Cacher les zones de saisies classiques
  if (c.catalog.mask) {
    let regex = tags.map(tag => `tag_${tag}_`).join('|');
    $('.tag').filter(function(){ return this.id.match(regex); }).hide();
  }

  Object.keys(arks).forEach( (tag) => {
    const selection = ot.selection[tag] = [];
    const field = pertag[tag];
    const value = arks[tag].join(',');
    const lang = field.lang || 'fr';
    const url = `${field.server}/api/searchwidgetbyark?q=${value}&lang=${lang}&theso=${field.theso}&format=full`;
    $.getJSON (url, function(data) {
      data.forEach((t) => {
        const last = t[t.length-1];
        const ark = last.arkId;
        let term = selection.find(t => t.ark === ark);
        if (term === undefined) {
          term = {
            ark,
            term: last.label,
            syno: last.altLabel,
            definition: last.definition,
            note: last.scopeNote,
            paths: []
          };
          if (last.labels) term.trads = last.labels;
          selection.push(term);
        }
        term.paths.push(t.map( tt => tt.label));
      });
      displaySelection();
    });
  });

  // On anime la recherche dans Opentheso
  let currPathPerTerm;
  // Clics sur les icônes : délégation sur le conteneur, car les résultats
  // sont ré-rendus à chaque recherche/sélection
  $('#idxOpentheso').on('click', '.opentheso_select', function(){
    const ark = $(this).attr("ark");
    const tag = $(this).attr("tag");
    const term = currPathPerTerm[ark];
    const selection = ot.selection;
    selection[tag] ??= [];
    if (!selection[tag].find(t => t.ark === term.ark)) {
      selection[tag].push(term);
    }
    displaySelection();
  });
  $('#idxOpentheso').on('click', '.opentheso_remove', function(){
    const ark = $(this).attr("ark");
    const selection = ot.selection;
    Object.keys(selection).forEach((tag) => {
      selection[tag] = selection[tag].filter( term => term.ark !== ark );
      if (selection[tag].length == 0) delete selection[tag];
    });
    displaySelection();
  });
  $('#idxOpentheso').on('click', '.opentheso_see', function(){
    const tag = $(this).attr("tag");
    const ark = $(this).attr("ark");
    const url = `${ot.c.pertag[tag].server}/api/ark:/${ark}`;
    window.open(url, '_blank');
  });
  $('#opentheso_open').click(function(){
    $("#idxOpentheso").jqxWindow({
      width: 900, height: 900, isModal: true
    }).show();
  });
  // Recherche automatique : lancée SEARCH_DELAY ms après la dernière frappe,
  // dès SEARCH_MIN_LENGTH caractères ; Entrée la lance immédiatement.
  const SEARCH_DELAY = 300;
  const SEARCH_MIN_LENGTH = 3;
  let searchTimer;
  let searchRequest;
  let lastSearch = '';

  const search = function(force) {
    clearTimeout(searchTimer);
    const value = $('#idxOpentheso .search').val().trim();
    const tag = $('#selectedOpentheso').val();
    const allLangs = $('#ToutesLanguesOpentheso').prop('checked');
    const key = `${tag}|${allLangs}|${value}`;
    if (value.length < SEARCH_MIN_LENGTH) {
      // Texte trop court : on abandonne la requête en cours et on vide les résultats
      if (searchRequest) searchRequest.abort();
      $('#idxOpentheso .search').removeClass('searching');
      $('#idxOpentheso .result').html('');
      lastSearch = '';
      return;
    }
    if (!force && key === lastSearch) return;
    lastSearch = key;
    // Une réponse lente ne doit pas écraser le résultat d'une recherche plus récente
    if (searchRequest) searchRequest.abort();
    const field = pertag[tag];
    const lang = field.lang || 'fr';
    const selectedLang = allLangs ? '' : `&lang=${lang}`;
    let url = `${field.server}/api/searchwidget?q=${encodeURIComponent(value)}${selectedLang}&theso=${field.theso}&format=full`;
    if (field.group) {
      url = url + `&group=${field.group}`;
    }
    const html = [];
    $('#idxOpentheso .search').addClass('searching');
    $('#idxOpentheso .result').html("");
    searchRequest = $.getJSON(url, function(paths) {
      const pathPerTerm = {};
      if (Array.isArray(paths)) {
        paths.forEach((path) => {
          const last = path[path.length-1];
          const ark = last.arkId;
          let term = pathPerTerm[ark];
          if (term === undefined) {
            term = pathPerTerm[ark] = {
              ark,
              term: last.label,
              syno: last.altLabel,
              definition: last.definition,
              note: last.scopeNote,
              paths: []
            };
            if (last.labels) term.trads = last.labels;
          }
          const p = [];
          for (let i=0; i < path.length; i++) {
            p.push(path[i].label);
          }
          term.paths.push(p);
        });
      }
      $('#idxOpentheso .search').removeClass('searching');
      currPathPerTerm = pathPerTerm;
      Object.keys(pathPerTerm).forEach((ark) => {
        const term = pathPerTerm[ark];
        html.push(getHtmlTerm(term, tag, 'select'));
      });
      $('#idxOpentheso .result').html(html.join("\n"));
      initTooltips();
    }).fail(function(jqXHR, textStatus) {
      // Requête annulée par une recherche plus récente : rien à faire
      if (textStatus === 'abort') return;
      $('#idxOpentheso .search').removeClass('searching');
      lastSearch = ''; // permet de relancer la même recherche
    });
  };

  $('#idxOpentheso .search')
    .on('input', function() {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(search, SEARCH_DELAY);
    })
    .on('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault(); // ne pas soumettre le formulaire de catalogage
        search(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clearTimeout(searchTimer);
        if (searchRequest) searchRequest.abort();
        $('#idxOpentheso .search').removeClass('searching');
        $('#idxOpentheso .result').html('');
        lastSearch = '';
      }
    });
  // Changer de thesaurus ou de langue relance la recherche en cours
  $('#selectedOpentheso, #ToutesLanguesOpentheso').on('change', () => search());

  // Alimentation des <input> avec les termes/id Opentheso quand le formulaire
  // est envoyé
  const classicCheck = Check; // Au secours ! une fonction Check() globale.
  Check = function() {
    // Suppression des zones classiques
    let regex = tags.map(tag => `tag_${tag}_`).join('|');
    $('.tag').filter(function(){ return this.id.match(regex); }).remove();

    const html = [];
    let iTag = 1;
    fields.forEach((field) => {
      const {tag, ark} = field;
      const selection = ot.selection[tag];
      if (selection === undefined) return;
      selection.forEach((term) => {
        html.push(`
          <input type="text" name="tag_${tag}_indicator1_${iTag}" value=" " />
          <input type="text" name="tag_${tag}_indicator2_${iTag}" value=" " />
          <input type="text" name="tag_${tag}_code_${ark}_${iTag}_1" value="${ark}" />
          <input type="text" name="tag_${tag}_subfield_${ark}_${iTag}_1" value="${term.ark}" />
          <input type="text" name="tag_${tag}_code_a_${iTag}_2" value="a" />
          <input type="text" name="tag_${tag}_subfield_a_${iTag}_2" value="${term.term}" />
        `);
        iTag++;
      });
    });
    $('form[name="f"]').append(html.join("\n"));
    classicCheck();
  };
}

async function pageCatalog() {
  // FIXME: just fetch the 1st server...
  const { server } = ot.c.fields[0];
  const url = `${server}/openapi/v1/ping`;
  try {
    await fetch(url);
    pageCatalogUpdate();
  } catch(error) {
    $('.toolbar-tabs').append(`
      <li role="presentation">
        <a id="opentheso-tab" data-tabid="99" href="#tab99XX" aria-controls="#tab99XX" role="tab" data-toggle="tab">Opentheso DOWN</a>
      </li>`);
    $('#saverecord').html('NON !');
  }

}

function displaySelection() {
  // Màj de la zone des termes sélectionnés
  const c = ot.c;
  const fields = c.fields;
  const selection = ot.selection;
  const terms = [];
  let html = [];
  fields.forEach((field) => {
    const tag = field.tag;
    if (selection[tag] === undefined) return;
    html.push(`
      <div class="microtheso">
        <h1>${field.name}</h1>
    `);
    selection[tag].forEach((term) => {
      html.push(getHtmlTerm(term, tag, 'remove'));
    });
    html.push('</div>');
  });

  html = html.join("\n");
  $("#idxOpentheso .selection").html(html);
  initTooltips();
}


function getHtmlTerm(term, tag, action) {
  let html = [];
  let tooltip = [];
  tooltip.push('<p>');
  term.paths.forEach((path) => {
    let p = [...path];
    p[p.length-1] = "<b style='text-decoration: underline;'>" + p[p.length-1] + '</b>';
    tooltip.push(`<i class='fa fa-home' aria-hidden='true'></i> ${p.join(' > ')}`)
  });
  tooltip.push('</p>');
  if (term.trads) {
    tooltip.push(
      '<p><b>TRADUCTION</b> : ' +
      Object.keys(term.trads).sort().map(lang => `(${lang}): ${term.trads[lang]}`).join(' — ') +
      '</p>'
    );
  }
  if (term.syno) {
    tooltip.push(`<p><b>VARIANTE</b> : ${term.syno.join(' • ')}</p>`);
  }
  if (term.definition) {
    tooltip.push(`<p><b>DÉFINITION</b> : ${term.definition.join(' • ')}</p>`);
  }
  if (term.note) {
    tooltip.push(`<p><b>NOTE</b> : ${term.note.join(' • ').replace(/"/g, '\"')}</p>`);
  }
  tooltip = tooltip.join('').replaceAll('"', "''");
  let icon = action === 'select' ? 'fa-plus-circle' : 'fa-minus-circle';
  html.push(`
    <p>
      <span class="opentheso_${action}" ark="${term.ark}" tag="${tag}">
        <i class='fa ${icon}' title='OK'></i>
      </span>
      <span class="opentheso_term">
        <a class="ark" data-toggle="tooltip" data-bs-toggle="tooltip" data-placement="right" data-bs-placement="right" title="${tooltip}">${term.term}</a>
      </span>
      <span class="opentheso_see" tag="${tag}" ark="${term.ark}"></span>
    </p>
  `);
  return html.join("\n");
}


function initTooltips() {
  // Bootstrap 5 exige un booléen pour l'option "html"
  // (html: 1 lève une TypeError qui empêche l'attachement des clics)
  if ($.fn.tooltip) {
    $('[data-toggle="tooltip"], [data-bs-toggle="tooltip"]').tooltip({ html: true });
  }
}


function pageOpacDetail() {
  $('head').append('<link rel="stylesheet" type="text/css" href="/api/v1/contrib/opentheso/static/opentheso.css">');
  const {c} = ot;
  const arkPerTag = {};
  // Récupération des arks
  $('.opentheso-tag-ark').each(function(){
    const elt = $(this);
    const ark = elt.attr('ark');
    const tag = elt.attr('tag');
    const arks = arkPerTag[tag] ||= [];
    arks.push(ark);
  });
  if (Object.keys(arkPerTag).length === 0) return;

  $('.nav-tabs').append(`
    <li id="tab_opentheso" class="nav-item" role="presentation">
     <a href="#opentheso" class="nav-link" id="tab_opentheso-tab" data-toggle="tab" data-bs-toggle="tab" data-target="#opentheso" data-bs-target="#opentheso" role="tab" aria-controls="tab_opentheso" aria-selected="false">Opentheso</a>
    </li>
  `);
  $('.tab-content').append(`
    <div id="opentheso" class="tab-pane" role="tabpanel" aria-labelledby="tab_opentheso-tab">
      <button class="btn btn-primary" id="opentheso-query">Interroger</button>
    </div>
  `);

  // Les liens hors de la barre d'onglets (ex. icône ot-logo de la XSL) doivent activer l'onglet :
  // avec Bootstrap 5, un simple href=#opentheso n'affiche pas le tab-pane.
  $('a[href="#opentheso"]').not('#tab_opentheso-tab').click(function(e) {
    e.preventDefault();
    const link = document.getElementById('tab_opentheso-tab');
    link.click();
    link.scrollIntoView();
  });

  let tabClicked = false;
  const arkCount = new Set();
  $('a[href=#opentheso]').click(function() {
    if (tabClicked) return;
    tabClicked = true;
    let firstField = true;
    $('#opentheso').html("<div>Chargement en cours...</div>");
    const searchBase = '/cgi-bin/koha/opac-search.pl?q=an:';
    const tags = Object.keys(arkPerTag);
    retrievedTagsCount = 0;
    tags.forEach((tag) => {
      const arks = arkPerTag[tag];
      const field = c.pertag[tag];
      const lang = field.lang || 'fr';
      const url = `${field.server}/api/searchwidgetbyark?q=${arks.join(',')}&lang=${lang}&theso=${field.theso}&format=full`;
      $.getJSON(url, function(terms) {
        retrievedTagsCount++;
        let html = [];
        html.push(`
          <div id="opentheso-${tag}" class="opentheso-field">
            <h1>${field.name}</h1>
        `);
        terms.forEach((paths) => {
          const allArks = paths.map(p => p.arkId);
          allArks.forEach(ark => arkCount.add(ark));
          const max = paths.length;
          const term = paths[paths.length-1];
          html.push(`
            <div class="opentheso-term">
              <h2>
                <a href="${searchBase}${term.arkId}" target="_blank">
                  ${term.label}
                </a>
                <span class="ark-count ark-${term.arkId.replace(/\//g, '-')}">0</span>
              </h2>
              <ul>
          `);
          if (term.altLabel) {
            html.push(`
              <li>
                <b>Synonymes: </b>
                ${term.altLabel.join(' ; ')}
              </li>
            `);
          }
          if (term.definition) {
            html.push(`
              <li>
                <b>Définition: </b>
                ${term.definition.join(' ')}
              </li>
            `);
          }
          if (term.labels) {
            const {labels} = term;
            html.push(`
              <li>
                <b>Traduction: </b>
                ${Object.keys(labels).sort().map(lang => lang + ': ' + labels[lang]).join(' ; ')}
              </li>
            `);
          }
          if (paths.length > 1) {
            html.push(`
              <li>
                <b>Hiérarchie:</b>
            `);
            for (let i=0; i < max; i++) {
              const t = paths[i];
              const arkQueryDown = allArks.slice(i, max).join(' OR ');
              const arkQueryTop = allArks.slice(0, i+1).join(' OR ');
              const linkDown = i !== max-1
                ? `
                  <a
                    href="${searchBase}${arkQueryDown}"
                    title="Tous les termes vers le bas"
                    target="_blank"
                  >
                    ⬇️
                  </a>`
                : '';
              const linkTop = i > 0
                ? `
                  <a
                    href="${searchBase}${arkQueryTop}"
                    title="Tous les termes vers le haut"
                    target="_blank"
                  >
                    ⬆️
                  </a>`
                : '';
              const linkTree = i > 0
                ? `
                  <span
                    ark="${t.arkId}"
                    tag="${tag}"
                    class="opentheso-tree-search"
                    title="Tous les termes de l'arbre"
                  >
                    ↘️
                  </span>`
                : '';
              html.push(`
                <div class="opentheso-hierarchie-${i}">
                  <a href="${searchBase}${t.arkId}" target="_blank">
                    ${t.label}
                  </a>
                  <span class="ark-count ark-${t.arkId.replace(/\//g, '-')}">0</span>
                  ${linkTop}
                  ${linkDown}
                  ${linkTree}
                  <span class="opentheso_see" tag="699" ark="26678/pcrtZIDw0jPnYY"></span>
                </div>`);
            }
            html.push('</ul></li>');
          }
          html.push('</ul></div>');
        });
        html.push('</div>');
        html = html.join("\n");
        if (firstField) {
          $('#opentheso').html(html);
          firstField = false;
        } else {
          $('#opentheso').append(html);
        }
        if (retrievedTagsCount == tags.length) {
          let arks = Array.from(arkCount);
          if (arks.length) {
            $.getJSON('/api/v1/contrib/opentheso/ark_counts', { arks: arks.join(',') })
              .done(function(res) {
                arks.forEach((ark) => {
                  const e = $(`.ark-${ark.replace(/\//g, '-')}`);
                  e.html((res.counts && res.counts[ark]) || 0);
                });
              });
          }
          $('.opentheso-tree-search').click(function() {
            const e = $(this);
            const ark = e.attr('ark');
            const tag = e.attr('tag');
            const field = c.pertag[tag];
            const url = `${field.server}/api/ark/allchilds?ark=${ark}`;
            $.getJSON(url, function(res) {
              if (res.message) return;
              const url = `${searchBase}${res.arks.join(' OR ')}`;
              window.open(url, '_blank').focus();
            });
          });
        }
      });
    });
  });
}

function run(conf) {
  const c = ot.c = conf;
  const pertag = c.pertag = {};
  c.fields.forEach(field => pertag[field.tag] = field);

  if (c.catalog.enable && $('body').is("#cat_addbiblio")) {
    pageCatalog();
  }
  if ($('body').is('#opac-detail')) {
    pageOpacDetail();
  }
}


$.extend({
  tamilOpentheso: (c) => run(c),
});

// La config est passée via l'attribut data-config de la balise
// <script src="...opentheso.js" data-config="..."> (pas de JS inline, compatible CSP)
const currentScript = document.currentScript;
if (currentScript && currentScript.dataset.config) {
  run(JSON.parse(currentScript.dataset.config));
}


})( jQuery );
