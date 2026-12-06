package Koha::Plugin::Tamil::Opentheso;

use Modern::Perl;
use utf8;
use base qw(Koha::Plugins::Base);
use CGI qw(-utf8);
use C4::Biblio;
use Koha::Cache;
use Mojo::UserAgent;
use Mojo::JSON qw(decode_json encode_json);
use JSON qw/ to_json /;
use Template;
use YAML;
use MARC::Field;
use List::Util qw/ uniq /;
use Search::Elasticsearch;

our $metadata = {
    name            => 'Tamil Opentheso',
    description     => 'Intégration de Opentheso à Koha',
    author          => 'Tamil s.a.r.l.',
    date_authored   => '2023-01-27',
    date_updated    => "2026-12-06",
    minimum_version => '23.11.00.000',
    maximum_version => undef,
    copyright       => '2023',
    version         => '1.1.3',
};


sub new {
    my ($class, $args) = @_;

    $args->{metadata} = $metadata;
    $args->{metadata}->{class} = $class;
    $args->{cache} = Koha::Cache->new();
    $args->{logger} = Koha::Logger->get({ interface => 'api' });

    $class->SUPER::new($args);
}


sub config {
    my $self = shift;

    my $c = $self->{c};
    my $logger = $self->{logger};
    unless ($c) {
        $c = $self->retrieve_data('c');
        if ($c) {
            utf8::encode($c);
            $c = decode_json($c);
        }
        else {
            $c = {};
        }
    }

    $c->{metadata} = $self->{metadata};

    $self->{args}->{c} = $c;

    return $c;
}


sub configure {
    my ($self, $args) = @_;
    my $cgi = $self->{'cgi'};

    my $template = $self->get_template({ file => 'configure.tt' });
    my $c;
    if ( $cgi->param('save') ) {
        $c = $cgi->param('c');
        $self->store_data({ c => $c });
    }
    else {
        $c = $self->retrieve_data('c');
        unless ($c) {
            $c =  $self->mbf_read("frantiq-conf.json");
            utf8::decode($c);
        }
    }
    $template->param( c => $c );
    $self->output_html( $template->output() );
}


sub tool {
    my ($self, $args) = @_;

    my $cgi = $self->{cgi};

    my $template;
    my $c = $self->config();
    my $ws = $cgi->param('ws');
    if ( $ws ) {
		if ($ws eq 'fixark') {
            $template = $self->get_template({ file => 'fixark.tt' });
            if (my @arktobn = $cgi->multi_param('arktobn')) {
                # Les notices ne sont modifiées que sur un POST : le jeton CSRF n'est
                # vérifié par Koha que pour les POST, un GET avec confirm=1 est ignoré
                my $confirm = $cgi->request_method eq 'POST' && $cgi->param('confirm');
                my $arks = $self->fix_ark($arktobn[0], $confirm);
                $template->param( arks => $arks );
            }
        }
    }
    else {
        $template = $self->get_template({ file => 'home.tt' });
        # home.html est généré par pandoc lors du build du .kpz (build-kpz.sh)
        my $html = $self->mbf_read("home.html");
        if ($html) {
            utf8::decode($html);
        }
        else {
            $self->{logger}->warn("home.html introuvable : reconstruire le .kpz avec build-kpz.sh (pandoc requis)");
            $html = q{};
        }
        $template->param( home_html => $html );
    }
    $template->param( c => $self->config() );
    $template->param( WS => $ws ) if $ws;
    $self->output_html( $template->output() );
}


sub intranet_js {
    my $self = shift;
    # Pas de JS inline (compatible CSP) : on charge le fichier statique du
    # plugin et on lui passe la config via l'attribut data-config
    my $js_file = '/api/v1/contrib/opentheso/static/opentheso.js?v=' . $metadata->{version};
    my $c = $self->config();
    my $json = to_json($c);
    # Le pipeline Template Toolkit encode la page en UTF-8 : il faut lui
    # fournir une chaîne de caractères, pas des octets (sinon double encodage)
    utf8::decode($json) unless utf8::is_utf8($json);
    $json =~ s/&/&amp;/g;
    $json =~ s/</&lt;/g;
    $json =~ s/>/&gt;/g;
    $json =~ s/"/&quot;/g;
    return qq{<script src="$js_file" data-config="$json"></script>};
}


sub opac_js {
    shift->intranet_js();
}


sub fix_ark {
    my ($self, $ark_to_bn, $confirm) = @_;
    my @fixes = split /\r|\n/, $ark_to_bn;
    my $result = [];
    my $ark = [];
    for my $fix (@fixes) {
        $fix =~ s/^ *//;
        $fix =~ s/ *$//;
        next if $fix eq '';
        my @parts = split / |\t/, $fix;
        next if @parts < 2;
        my $ark_wrong = shift @parts;
        my $ark_good = shift @parts;
        my $res = { from => $ark_wrong, to => $ark_good, bn => \@parts };
        push @$result, $res;
        push @$ark, $ark_wrong unless @parts;
    }

    my $ec = C4::Context->config('elasticsearch');
    my $e = Search::Elasticsearch->new( nodes => $ec->{server} );
    my $query = {
        index => $ec->{index_name} . '_biblios',
        body => {
            _source => ["koha-auth-number"],
            size => '10000',
            query => { terms => { 'koha-auth-number' => $ark } }
        }
    };
    my $res = $e->search($query);
    #$logger->warn('retour query ES');
    my $hits = $res->{hits}->{hits};
    my $ark_to_bib;
    for my $hit (@$hits) {
        for my $ark (@{ $hit->{_source}->{'koha-auth-number'} }) {
            push @{$ark_to_bib->{$ark}}, $hit->{_id};
        }
    }
    for my $res (@$result) {
        my $bn = $res->{bn};
        next if @$bn;
        my $ark_wrong = $res->{from};
        my $bn_found = $ark_to_bib->{$ark_wrong};
        next unless $bn_found;
        $res->{bn} = $bn_found;
    }
    # Tri des biblionumber
    $_->{bn} = [ sort { $a <=> $b } @{$_->{bn}} ]
        for @$result;

    if ($confirm) {
        for my $res (@$result) {
            my $bn = $res->{bn};
            next unless @$bn;
            my $ark_wrong = $res->{from};
            my $ark_good = $res->{to};
            for my $biblionumber (@$bn) {
                my $biblio = Koha::Biblios->find( $biblionumber );
                my $record = $biblio->metadata->record();
                for my $field ($record->field('6..', '7..')) {
                    # MARC::Field ne sait pas modifier une sous-zone répétée en place :
                    # on reconstruit la zone avec l'ARK corrigé en $4
                    my @subf = map {
                        my ($code, $value) = @$_;
                        ( $code, $code eq '4' && $value eq $ark_wrong ? $ark_good : $value );
                    } $field->subfields();
                    $field->replace_with( MARC::Field->new(
                        $field->tag, $field->indicator(1), $field->indicator(2), @subf ) );
                }
                ModBiblio( $record, $biblionumber, $biblio->frameworkcode );
            }
        }
    }
    return $result;
}


=encoding utf8

=head2 elasticsearch_to_document

Hook de plugin appelé par Koha (C<Koha::SearchEngine::Elasticsearch::marc_records_to_documents>)
pour chaque notice, juste avant son envoi à Elasticsearch. Il enrichit le
document à indexer avec des informations extraites des thesaurus Opentheso ;
la notice MARC n'est pas modifiée.

Paramètres reçus de Koha (hashref) :

=over

=item record

La notice, objet C<MARC::Record>, lue directement (pas de conversion).

=item document

Le document Elasticsearch en cours de construction (hashref champ d'index =>
arrayref de valeurs). Il est modifié en place.

=item index

L'index (C<biblios> ou C<authorities>). Non utilisé : seules les zones
déclarées dans la configuration sont traitées.

=back

Fonctionnement, piloté par la configuration du plugin :

=over

=item *

Ne fait rien si C<indexing.enable> est faux.

=item *

Pour chaque élément de C<fields> qui a une clé C<esindex>, parcourt les
occurrences de la zone C<tag> de la notice et lit l'ARK du terme en sous-zone
C<$4> (codée en dur : la clé C<ark> de la configuration n'est pas utilisée ici).

=item *

Récupère le terme par le service web Opentheso C<searchwidgetbyark>
(C<server>, C<theso>, C<lang>, format C<full>). La réponse est mise en cache
(clé : l'ARK) pour C<indexing.cacheTimeout> secondes, ce qui évite un appel
HTTP par terme lors d'une réindexation complète. Seul le premier chemin
hiérarchique renvoyé est conservé ; son dernier élément est le terme lui-même.

=item *

C<esindex> associe une information du terme au champ d'index qui la reçoit,
par exemple C<< { altLabel => 'subject', labels => 'subject', definition => 'note' } >> :
C<altLabel> (formes rejetées) et C<definition> sont des listes, C<labels>
(traductions) un hash langue => libellé dont seules les valeurs sont indexées.

=item *

Dédoublonne et trie (sans tenir compte de la casse) les valeurs des champs
d'index enrichis, ainsi que celles du champ C<subject>.

=back

Si le serveur Opentheso ne répond pas, C<< $ua->get(...)->result >> lève une
exception : Koha l'intercepte (C<Koha::Plugins::call>), l'écrit dans les logs
et indexe la notice sans enrichissement.

=cut

sub elasticsearch_to_document {
    my ($self, $params) = @_;

    my $c = $self->config();
    return unless $c->{indexing}->{enable};
    my $cacheTimeout = $c->{indexing}->{cacheTimeout};

    my $record = $params->{record};
    my $doc = $params->{document};
    my $cache = $self->{cache};
    my $ua  = $self->{ua} ||= Mojo::UserAgent->new;
    my %to_field;

    for my $th (@{$c->{fields}}) {
        next unless my $esindex = $th->{esindex};
        for my $field ($record->field($th->{tag})) {
            my $ark = $field->subfield('4');
            next unless $ark;
            my $term = $cache->get_from_cache($ark);
            unless ($term) {
                my $url = $th->{server} . "/api/searchwidgetbyark?q=$ark\&lang=" . $th->{lang} . "\&theso=" .
                    $th->{theso} . "\&format=full";
                my $res = $ua->get($url)->result;
                if ($res) {
                    my $content = $res->json;
                    $term = $res->json;
                    $term = $term->[0];
                    $cache->set_in_cache($ark, $term, { expiry => $cacheTimeout });
                }
                else {
                    say "NONNNNNNNNN";
                    exit;
                }
            }
            my $last = $term->[-1];
            while (my ($from, $to) = each %$esindex) {
                $to_field{$to} = 1;
                my $f = $last->{$from};
                next unless $f;
                my @values = ref($f) eq 'ARRAY' ? @$f :
                             ref($f) eq 'HASH'  ? values %$f : [$f];
                push @{$doc->{$to}}, $_ for @values;
            }
        }
    }

    # Dédoublonnages des valeurs multiples
    my @names = keys %to_field;;
    push @names, 'subject';
    for my $name ( @names) {
        next unless $doc->{$name};
        my @values = @{ $doc->{$name} };
        @values = uniq sort { lc $a cmp lc $b } @values;
        $doc->{$name} = \@values;
    }
}


sub api_namespace {
    my $self = shift;
    return 'opentheso';
}


sub api_routes {
    my ($self) = @_;

    return {
        '/ark_counts' => {
            get => {
                'x-mojo-to' => 'Tamil::Opentheso::Controller#ark_counts',
                produces    => ['application/json'],
                tags        => ['plugin'],
                parameters  => [
                    {
                        name        => 'arks',
                        in          => 'query',
                        required    => JSON::true,
                        type        => 'string',
                        description => 'Liste d\'ARK séparés par des virgules',
                    },
                ],
                responses => {
                    200 => {
                        description => 'Nombre de notices par ARK',
                        schema      => {
                            type       => 'object',
                            properties => {
                                counts => {
                                    type                 => 'object',
                                    additionalProperties => {
                                        type => 'integer',
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
    };
}


sub ark_counts {
    my ( $self, $arks ) = @_;

    require Koha::SearchEngine;
    require Koha::SearchEngine::Search;
    require Koha::SearchEngine::QueryBuilder;

    my $index    = $Koha::SearchEngine::BIBLIOS_INDEX;
    my $searcher = Koha::SearchEngine::Search->new( { index => $index } );
    my $builder  = Koha::SearchEngine::QueryBuilder->new( { index => $index } );

    my $counts = {};
    foreach my $ark ( @$arks ) {
        next unless $ark =~ m{^[\w\-./:]+$};
        next if $counts->{$ark};
        my $query_str = 'koha-auth-number:"' . $ark . '"';
        my ( undef, $query ) = $builder->build_query_compat( undef, [$query_str] );
        my $total = eval { $searcher->count($query) };
        $counts->{$ark} = $@ ? 0 : ( $total // 0 );
    }

    return $counts;
}


sub static_routes {
    my ( $self, $args ) = @_;

    my @filenames = qw(
        opentheso.js
        opentheso.css
        img/ot-logo.png
        img/logo-opentheso-titre.svg
        img/cata-opentheso.png
        img/tamil-logo-small.png
    );

    my $spec = {};
    foreach my $filename (@filenames) {
        $spec->{"/$filename"} = {
            get => {
                'x-mojo-to' => 'Static#get',
                tags        => ['pluginStatic'],
                responses   => {
                    200 => {
                        description => 'File found',
                        schema      => {
                            type => 'file',
                        },
                    },
                    404 => {
                        description => 'File not found',
                        schema      => {
                            type => 'object',
                            properties => {
                                error => {
                                    type => 'string',
                                },
                            },
                        },
                    },
                },
                parameters => [
                    # This parameter is appended by jQuery to disable browser cache
                    {
                        name => '_',
                        in   => 'query',
                        type => 'string',
                    },
                    # Version du plugin, pour invalider le cache navigateur (cf. intranet_js)
                    {
                        name => 'v',
                        in   => 'query',
                        type => 'string',
                    },
                ],
            },
        };
    }

    return $spec;
}


sub install() {
    my ($self, $args) = @_;
}


sub upgrade {
    my ($self, $args) = @_;

    my $dt = DateTime->now();
    $self->store_data( { last_upgraded => $dt->ymd('-') . ' ' . $dt->hms(':') } );

    return 1;
}


sub uninstall() {
    my ($self, $args) = @_;
}

1;
