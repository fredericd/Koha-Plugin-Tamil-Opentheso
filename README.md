# Plugin Tamil Opentheso

[Opentheso](https://opentheso.hypotheses.org) est une application qui permet
d’interroger, d'enrichir et/ou de corriger les termes consitutant des
thesaurus, de créer les termes et de les placer dans une hiérarchie de termes.
La recherche et l’utilisation des termes ne requiert aucune authentification
préalable. En revanche, un _login_ est impératif pour modifier ou créer des
termes.

L'application Opentheso peut être utilisée via une interface web, ou bien exploitée
directement depuis une autre application de base de données au moyen de
services web. C'est au moyen des services web d'Opentheso que le plugin Tamil
Opentheso fonctionne.

Opentheso a été créé à la demande de la Fédération et ressources sur
l’Antiquité (GDS Frantiq), pour la gestion du thesaurus
[Pactols](https://pactols.frantiq.fr). C'est aujourd'hui un outil générique
proposé dans la grille de services de la TGIR
[Huma-Num](https://www.huma-num.fr). Le plugin Koha Tamil Opentheso a été
développé à la demande de Frantiq et mis à disposition de la communauté des
utilisateurs de Koha.

Le plugin **Tamil Opentheso** permet d'exploiter depuis Koha un ou plusieurs
thesaurus gérés dans un ou plusieurs serveurs Opentheso et de réaliser deux
grandes catégories de tâches :

1. **Catalogage** — Dans les grilles de saisie de Koha, un onglet Opentheso est
   ajouté. Il contient la liste des termes d'Opentheso contenus dans la notice
   MARC. Une barre de recherche permet d'interroger directement des thesaurus
   et de lier des termes à la notice Koha. La forme principale du terme est
   placée dans une sous-zone MARC ($a) et l'identifiant ARK du terme dans une
   autre sous-zone (paramétrable). Les termes sont affichés avec des
   informations extraites des thesaurus : chemin complet du terme dans sa/ses
   hiérarchies ; traductions ; notes et variantes.

1. **Affichage** — Dans les affichages des notices, à l'OPAC et en PRO, les
   termes sont enrichis d'informations extraites des thesaurus.

## Installation

**Activation des plugins** — Si ce n'est pas déjà fait, dans Koha, activez les
plugins. Demandez à votre prestataire Koha de le faire, ou bien vérifiez les
points suivants :

- Dans `koha-conf.xml`, activez les plugins.

**Construction de l'archive .kpz** — Pour reconstruire le plugin depuis les
sources, lancez `./build-kpz.sh` (prérequis : `pandoc` et `zip`). Le script
convertit `README.md` en `home.html` avec pandoc, puis zippe l'arborescence
`Koha/` dans `releases/koha-plugin-tamil-opentheso-<version>.kpz`.

**Moteur de recherche** — Le plugin requiert **Elasticsearch** comme moteur de
recherche de Koha (préférence système `SearchEngine` définie sur
`Elasticsearch`). Le comptage des notices par ARK, exposé via
`/api/v1/contrib/opentheso/ark_counts`, s'appuie sur
`Koha::SearchEngine::Search->count()`, qui n'existe que côté Elasticsearch :
Zebra n'est pas supporté.

**📁 TÉLÉCHARGEMENT** — Récupérez sur le site [Tamil](https://www.tamil.fr)
l'archive de l'Extension **[Tamil
Opentheso](https://www.tamil.fr/download/koha-plugin-tamil-opentheso-1.1.3.kpz)**.

Dans l'interface pro de Koha, allez dans `Outils > Outils de Plugins`. Cliquez
sur Télécharger un plugin. Choisissez l'archive **téléchargée** à l'étape
précédente. Cliquez sur Télécharger.

## Configuration

### Paramétrage du plugin

Dans les Outils de plugin, vous voyez l'extension **Tamil Opentheso**.  Lancez
le plugin puis cliquez sur Configurer. Vous y trouverez une zone de saisie
contenant la structure de données, sérialisée en JSON, qui pilote le
fonctionnement du plugin. Notez qu'après l'installation du plugin, les
paramètres sont initialisés par défaut pour lier Koha au thesaurus
[Pactols](https://pactols.frantiq.fr), ainsi qu'à deux autres thesaurus gérés
dans deux autres serveurs Opentheso. C'est une bonne base de travail. Vous
pouvez y revenir en vidant la zone de saisie.

```json
{
  "fields": [
    {
      "tag": "695",
      "ark": "4",
      "name": "Architecture",
      "server": "https://opentheso.huma-num.fr",
      "theso": "th366",
      "lang": "fr"
    },
    {
      "tag": "696",
      "ark": "4",
      "name": "Type et matériaux d'inscriptions",
      "server": "https://thesaurus.mom.fr",
      "theso": "4",
      "group": "MT94,MT_13",
      "lang": "fr"
    },
    {
      "tag": "697",
      "ark": "4",
      "name": "Lieu",
      "server": "https://pactols.frantiq.fr",
      "theso": "th17",
      "lang": "fr"
    },
    {
      "tag": "698",
      "ark": "4",
      "name": "Époque",
      "server": "https://pactols.frantiq.fr",
      "theso": "TH_1",
      "group": "G124",
      "lang": "fr"
    },
    {
      "tag": "699",
      "ark": "4",
      "name": "Sujet",
      "server": "https://pactols.frantiq.fr",
      "theso": "TH_1",
      "group": "G116,G126,G122,G173,G128,G137,G120,G135,G118,G130,G132",
      "lang": "fr"
    }
  ],
  "catalog": {
    "enable": 1,
    "mask": 1
  }
}
```

- **fields** — C'est un tableau des champs liés à un thesaurus Opentheso :
  - **tag** — Le tag de la zone MARC où le terme est placé. Le terme retenu est
    placé dans la sous-zone **$a** de cette zone.
  - **ark** — La sous-zone dans laquelle recopier l'identifiant ARK du terme. En
    général, c'est un code **$4** ou **$0**.
  - **name** — Le nom du thesaurus, tel qu'il sera présenté par le plugin.
  - **server** — L'URL du serveur Opentheso.
  - **theso** — Le code du thesaurus.
  - **group** — Information facultative. Si absent, tout le thesaurus est
    utilisé, sinon le plugin utilse les collections (ou groupes) listées ici
    (séparées par des virgules).
  - **lang** — Le code langue (fr, en) à utiliser. Les termes seront affichés
    dans cette langue. Les termes retenus seront dans cette langue.
- **catalog** — Les paramétres d'utilisation du plugin en catalogage Koha.
  - **enable** — Active ou non le plugin sur la page de catalogage.
  - **mask** — Masque les champs de catalogage _classiques_.

### Paramétrage de Koha

Pour utiliser le plugin Tamil Opentheso, ajoutez des zones MARC spécifiques à
vos grilles de catalogage. Moifiez vos feuilles de styles XSL pour afficher les
nouvelles zones. Enfin, révisez le paramétrage du moteur d'indexation.

Vous créez par exemple une zone **699** pour la lier à un thesaurus **Sujet**.
La zone 699 doit contenir deux sous-zones, une première pour le terme retenu et
une seconde pour son identifiant ARK. Ce serait par exemple :

- `$a` : Sujet
- `$4` : ARK

Pour afficher cette nouvelle zone, vous modifiez vos feuilles de style XSL, OPAC
et PRO. Par exemple pour l'OPAC, créez un template que vous appelez ensuite
depuis la feuille de style de la page de détail :

```xml
<xsl:template name="tag_opentheso">
  <xsl:param name="tag"/>
  <xsl:param name="label"/>
  <xsl:if test="marc:datafield[@tag=$tag]">
    <span class="results_summary">
      <span class="label">
        <xsl:value-of select="$label"/>
        <xsl:text> : </xsl:text>
      </span>
      <xsl:for-each select="marc:datafield[@tag=$tag]">
        <a>
          <xsl:attribute name="href">
            <xsl:text>/cgi-bin/koha/opac-search.pl?q=an:</xsl:text>
            <xsl:value-of select="marc:subfield[@code=4]"/>
          </xsl:attribute>
          <xsl:attribute name="class">
            <xsl:text>ark</xsl:text>
          </xsl:attribute>
          <xsl:for-each select="marc:subfield[@code='a']">
            <xsl:value-of select="."/>
          </xsl:for-each>
          <xsl:if test="not(marc:subfield[@code='a'])">
            <xsl:text>Pas de terme</xsl:text>
          </xsl:if>
        </a>
        <xsl:if test="not (position()=last())">
          <xsl:text> ; </xsl:text>
        </xsl:if>
      </xsl:for-each>
    </span>
  </xsl:if>
</xsl:template>
```

### Indexation Elasticsearch

Le plugin peut enrichir l'index Elasticsearch des notices bibliographiques
avec des informations extraites des thesaurus : formes rejetées (synonymes),
traductions et définitions des termes liés à la notice. Une recherche sur
« Moyen Âge » ou « Medieval Period » retrouve ainsi les notices indexées avec
le terme Pactols « époque médiévale », même si ces formes ne figurent pas dans
la notice.

L'enrichissement se fait au moment où Koha construit le document envoyé à
Elasticsearch (hook de plugin `elasticsearch_to_document`), à chaque
indexation d'une notice (création, modification, réindexation complète).
La notice MARC n'est pas modifiée : seul le contenu de l'index change.

Il est piloté par deux entrées du paramétrage JSON :

```json
{
  "fields": [
    {
      "tag": "699",
      "server": "https://pactols.frantiq.fr",
      "theso": "TH_1",
      "lang": "fr",
      "esindex": {
        "altLabel": "subject",
        "labels": "subject",
        "definition": "note"
      }
    }
  ],
  "indexing": {
    "enable": 1,
    "cacheTimeout": 86400
  }
}
```

- **indexing** — Paramètres généraux de l'indexation.
  - **enable** — Active (1) ou non (0) l'enrichissement.
  - **cacheTimeout** — Durée en secondes pendant laquelle un terme récupéré
    auprès d'Opentheso est conservé dans le cache de Koha. Sans
    cache, chaque notice indexée provoquerait un appel au serveur Opentheso par
    terme : le cache rend supportable une réindexation complète.
- **esindex** — Dans chaque élément de **fields**, correspondance entre une
  information du terme Opentheso et le champ d'index Elasticsearch qui la
  reçoit. Un champ de **fields** sans **esindex** n'est pas enrichi. Les clés
  utilisables sont celles renvoyées par le service web Opentheso
  `searchwidgetbyark` (format `full`) :
  - **altLabel** — Les formes rejetées (synonymes) du terme.
  - **labels** — Les traductions du terme dans les autres langues.
  - **definition** — Les définitions du terme.

  Le champ d'index cible (`subject`, `su-geo`, `note`…) doit exister dans le
  paramétrage Elasticsearch de Koha (`mappings.yaml`).

Pour chaque notice indexée, le plugin :

1. parcourt les zones MARC déclarées dans **fields** qui ont un **esindex** ;
1. lit l'ARK du terme dans la sous-zone **$4** de chaque occurrence de la zone ;
1. récupère le terme auprès du serveur Opentheso (service web
   `searchwidgetbyark`), ou dans le cache s'il y est déjà ;
1. ajoute au document Elasticsearch les valeurs demandées par **esindex**,
   prises sur le terme lui-même (et non sur ses termes génériques) ;
1. dédoublonne et trie les valeurs des champs d'index enrichis, ainsi que du
   champ `subject`.

Après avoir activé l'indexation ou modifié **esindex**, réindexez les notices
pour que l'enrichissement s'applique aux notices existantes :

```bash
misc/search_tools/rebuild_elasticsearch.pl -b -v
```

## Catalogage

Dans le module de catalogage de Koha, un nouvel onglet Opentheso est affiché.
Il contient une section de recherche et une section d'affichage.

- Dans la section de recherche, vous pouvez sélectionner un thesaurus dans une
  boîte de liste. Dans une zone de saisie, vous entrez une expression de
  recherche. La recherche est lancée en pressant la touche Entrée. Le résultat
  est affiché. En survolant les termes, une info-bulle est affichée qui permet
  de replacer le terme dans sa hiérarchie, de voir ses traductions, et diverses
  informations complémentaires.

- Dans la section d'affichage, les termes Opentheso liés à la notice sont
  affichés. Ils sont regroupés par thesaurus. En survolant chaque terme, une
  info-bulle est affichée qui présente des informations complémenaires. Devant
  chaque terme, une icône permet de retirer le terme de la notice. Une autre
  icône permet d'ouvrir un onglet présentant le terme dans le serveur Opentheso
  relié.

![Catalogage](https://raw.githubusercontent.com/fredericd/Koha-Plugin-Tamil-Opentheso/master/Koha/Plugin/Tamil/Opentheso/img/cata-opentheso.png)

## VERSIONS

* **1.1.3** / décembre 2026 — Échappement des données venant d'Opentheso
  (libellés, synonymes, traductions, définitions, notes) en catalogage et à
  l'OPAC : un `<`, un `&` ou des guillemets dans un terme ne cassent plus
  l'affichage ; les définitions et notes en HTML sont affichées en texte ;
  en catalogage, un libellé contenant des guillemets n'est plus tronqué à
  l'enregistrement de la notice ; filtres d'échappement dans les gabarits du
  plugin ; suppression du code mort `jqxWindow`
* **1.1.2** / décembre 2026 — Catalogage : la recherche dans les thesaurus
  part automatiquement pendant la saisie (300 ms après la dernière frappe,
  dès 3 caractères), sans avoir à appuyer sur Entrée ; Échap vide les
  résultats ; une recherche plus récente annule la précédente ; changer de
  thesaurus ou de langue relance la recherche
* **1.1.1** / décembre 2026 — Indexation Elasticsearch opérationnelle sous
  Koha 25.11 : la fonction d'enrichissement de l'index devient le hook
  `elasticsearch_to_document` (elle s'appelait `marc_record_to_document` et
  n'était jamais appelée), documentée dans la section Indexation
  Elasticsearch ; plus de dépendance au module `MARC::Moose` (`MARC::Record`
  partout) ; page Fix ARK réparée (la page appelait `fix_ark`, qui n'existait
  pas) et correction effective des notices après confirmation ; OPAC :
  comptage des notices par ARK réparé (route `ark_counts` refusée par la
  validation OpenAPI de Koha 25.11) et l'icône Opentheso de la page de
  détail ouvre l'onglet Opentheso (Bootstrap 5) ; URL du JS suffixée par la
  version du plugin pour invalider le cache des navigateurs ; PRO : menu de
  la page du plugin replacé à gauche (Bootstrap 5) ; page d'accueil du
  plugin générée depuis ce README ; archives .kpz construites dans
  `releases/`, hors du dépôt git
* **1.1.0** / novembre 2026 — Fichiers statiques servis via
  `/api/v1/contrib/opentheso/static/` (plus besoin d'alias Apache `/plugin`) ;
  rendu markdown en HTML par pandoc à la construction du .kpz via
  `build-kpz.sh` (plus de dépendance `Pithub::Markdown`) ;
  comptage des notices par ARK via `$searcher->count()`
  (`/api/v1/contrib/opentheso/ark_counts`), ce qui requiert Elasticsearch
  comme moteur de recherche ; compatibilité Koha 25.11 (onglets Bootstrap 5 de
  l'éditeur de notices, double attribut `data-toggle`/`data-bs-toggle` pour
  couvrir aussi Bootstrap 4 : 23.11–24.05) et CSP (plus aucun JS inline : les
  scripts sont chargés via `<script src>` avec la config en attribut
  `data-config`)
* **1.0.1** / février 2023 — Version initiale

## LICENCE

This software is copyright (c) 2026 by Tamil s.a.r.l..

This is free software; you can redistribute it and/or modify it under the same
terms as the Perl 5 programming language system itself.

