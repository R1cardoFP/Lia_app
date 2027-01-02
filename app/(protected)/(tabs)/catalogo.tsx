import ErroConexao from '@/components/ErroConexao';
import { useAuth } from "@/hooks/useAuth";
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { default as React, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableHighlight,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReserva } from '../../../contexts/reservaContext';
import api, { API_URL } from '../../../services/api';

interface Categoria {
  id: string | number;
  description: string;
}

interface Kit {
  id: number;
  name: string;
  nome?: string;
  description: string;
  model?: string;
  image?: string;
  kit_unities_count: number;
  item_unities_count?: number;
  price_day?: number | string;
}

interface Equipamento {
  id: number;
  nome: string;
  model: string;
  image?: string;
  item_unities_count: number;
  price_day?: number | string;
}

function temPrecoDefinido(preco?: number | string | null): boolean {
  return (
    preco !== null &&
    preco !== undefined &&
    preco !== 'Não definido' &&
    !isNaN(Number(preco)) &&
    Number(preco) > 0
  );
}

function formatarDataPt(iso: string): string {
  return iso ? iso.split('-').reverse().join('/') : '';
}

function BadgeDisponibilidade({ quantidade }: { quantidade: number }) {
  if (quantidade <= 0) {
    return (
      <View style={[styles.badge, { backgroundColor: '#FFEBEE' }]}>
        <Text style={[styles.badgeText, { color: '#C62828' }]}>Esgotado</Text>
      </View>
    );
  }
  return (
    <View style={[styles.badge, { backgroundColor: '#E8F5E9' }]}>
      <Text style={[styles.badgeText, { color: '#2E7D32' }]}>{quantidade} disp.</Text>
    </View>
  );
}

export default function Catalogo() {
  const { user, logout } = useAuth();

  const userName = user?.name || 'Utilizador';
  const partesNome = user?.name?.trim().split(' ') || [];
  const userInitials =
    partesNome.length > 1
      ? (partesNome[0][0] + partesNome[partesNome.length - 1][0]).toUpperCase()
      : userName.substring(0, 2).toUpperCase();

  const obterUrlImagem = (caminho?: string | null): string | undefined => {
    if (!caminho) return undefined;
    return `${API_URL}/${caminho.startsWith('/') ? caminho.substring(1) : caminho}`;
  };

  const imageUri = user?.image
    ? `${API_URL}/${user.image.startsWith('/') ? user.image.substring(1) : user.image}`
    : undefined;

  const [categoriasDB, setCategoriasDB] = useState<Categoria[]>([{ id: 'Todos', description: 'Todos' }]);
  const [categoriaAtiva, setCategoriaAtiva] = useState<string | number>('Todos');
  const [destaquesKits, setDestaquesKits] = useState<Kit[]>([]);
  const [equipamentosItens, setEquipamentosItens] = useState<Equipamento[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [temMaisPaginas, setTemMaisPaginas] = useState(true);
  const [pesquisa, setPesquisa] = useState('');
  const [erroConexao, setErroConexao] = useState(false);

  const { reserva, adicionarItem, temDatasSelecionadas, totalItensCarrinho } = useReserva();
  const dataInicioReserva = reserva.dataInicio;
  const dataFimReserva = reserva.dataFim;
  const isCiclicaReserva = reserva.isCiclica;
  const diaCiclicoReserva = reserva.diaCiclico;

  const loadingMoreRef = useRef(false);
  const temMaisPaginasRef = useRef(true);

  const carregarCatalogo = useCallback(
    async (numeroPagina: number, catId: string | number, termoPesquisa: string) => {
      if (numeroPagina > 1 && (loadingMoreRef.current || !temMaisPaginasRef.current)) return;
      try {
        if (numeroPagina === 1) {
          setLoadingInitial(true);
        } else {
          loadingMoreRef.current = true;
          setLoadingMore(true);
        }

        setErroConexao(false);

        const ciclicaId =
          isCiclicaReserva && diaCiclicoReserva !== null ? Number(diaCiclicoReserva) + 2 : 1;

        let endpoint = `/catalogo?page=${numeroPagina}&categoria_id=${catId}&search=${encodeURIComponent(termoPesquisa)}`;
        if (temDatasSelecionadas) {
          endpoint += `&start_date=${dataInicioReserva}&end_date=${dataFimReserva}&ciclica_id=${ciclicaId}`;
        }

        const response = await api.get(endpoint);
        if (response.data.status === 'success') {
          const novosDados = response.data.data;
          const itensQueChegaram = novosDados.itens || [];
          const kitsQueChegaram = novosDados.kits || [];

          if (numeroPagina === 1 && novosDados.categorias) {
            setCategoriasDB([
              { id: 'Todos', description: 'Todos' },
              { id: 'Kits', description: 'Kits' },
              ...novosDados.categorias,
            ]);
          }
          if (numeroPagina === 1) {
            setDestaquesKits(kitsQueChegaram);
            setEquipamentosItens(itensQueChegaram);
          } else {
            setEquipamentosItens((listaAntiga) => [...listaAntiga, ...itensQueChegaram]);
          }
          setPaginaAtual(novosDados.paginacao.pagina_atual);
          temMaisPaginasRef.current = Boolean(novosDados.paginacao.tem_mais);
          setTemMaisPaginas(novosDados.paginacao.tem_mais);
        }
      } catch (error: any) {
        console.log('Erro ao carregar catálogo:', error);
        setErroConexao(true);
        if (error.response?.status === 401) {
          logout();
        }
      } finally {
        loadingMoreRef.current = false;
        setLoadingInitial(false);
        setLoadingMore(false);
      }
    },
    [temDatasSelecionadas, dataInicioReserva, dataFimReserva, isCiclicaReserva, diaCiclicoReserva, logout]
  );

  useFocusEffect(
    useCallback(() => {
      carregarCatalogo(1, categoriaAtiva, pesquisa);
    }, [carregarCatalogo, categoriaAtiva, pesquisa])
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      carregarCatalogo(1, categoriaAtiva, pesquisa);
    }, 300);
    return () => clearTimeout(timer);
  }, [carregarCatalogo, categoriaAtiva, pesquisa]);

  const mudarCategoria = (idCategoria: string | number) => {
    setCategoriaAtiva(idCategoria);
    temMaisPaginasRef.current = true;
    setTemMaisPaginas(true);
  };

  const aoChegarAoFimDaLista = () => {
    if (!loadingMore && temMaisPaginas) carregarCatalogo(paginaAtual + 1, categoriaAtiva, pesquisa);
  };

  const adicionarRapidoAoCarrinho = (artigo: any, isKit: boolean) => {
    const disponivel = Number(
      isKit ? artigo.item_unities_count ?? artigo.kit_unities_count ?? 0 : artigo.item_unities_count ?? 0
    );
    if (disponivel <= 0 || !temPrecoDefinido(artigo.price_day)) return;

    const existente = reserva.itens.find(
      (i) => Number(i.id) === Number(artigo.id) && Boolean(i.is_kit) === isKit
    );
    const novaQtd = existente ? Math.min(disponivel, existente.quantidadeSelecionada + 1) : 1;

    adicionarItem(
      {
        ...artigo,
        id: Number(artigo.id),
        nome: artigo.nome || artigo.name || 'Equipamento',
        is_kit: isKit,
        quantidade: disponivel,
      },
      novaQtd
    );
  };

  if (erroConexao && !loadingInitial) {
    return (
      <ErroConexao
        mensagem="Não foi possível carregar o catálogo. Verifica o Wi-Fi ou dados móveis."
        onTentarNovamente={() => carregarCatalogo(1, categoriaAtiva, pesquisa)}
      />
    );
  }

  if (loadingInitial && categoriasDB.length <= 1 && equipamentosItens.length === 0) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFF' }}>
        <ActivityIndicator size="large" color="#065294" />
      </View>
    );
  }

  const renderFooter = () => {
    if (!loadingMore) return <View style={{ height: 40 }} />;
    return (
      <View style={{ paddingVertical: 20 }}>
        <ActivityIndicator size="small" color="#065294" />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <FlatList
        data={equipamentosItens}
        keyExtractor={(item, index) => String(item.id) + index}
        style={{ backgroundColor: '#f4f7fc' }}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            {/* HERO AZUL */}
            <View style={styles.hero}>
              <View style={styles.heroRow}>
                <View>
                  <Text style={styles.saudacao}>Olá,</Text>
                  <Text style={styles.nomeUtilizador} numberOfLines={1}>
                    {userName}
                  </Text>
                </View>
                <TouchableOpacity style={styles.avatarContainer} onPress={() => router.push('/perfil')}>
                  {imageUri ? (
                    <Image source={{ uri: imageUri }} style={styles.imageAvatar} />
                  ) : (
                    <Text style={styles.avatarText}>{userInitials}</Text>
                  )}
                </TouchableOpacity>
              </View>

              {/* PESQUISA */}
              <View style={styles.pesquisaContainer}>
                <Ionicons name="search-outline" size={20} color="#9E9E9E" style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.pesquisaInput}
                  placeholder="Pesquisar equipamento ou modelo..."
                  placeholderTextColor="#9E9E9E"
                  value={pesquisa}
                  onChangeText={setPesquisa}
                  returnKeyType="search"
                />
                {pesquisa.length > 0 && (
                  <TouchableOpacity onPress={() => setPesquisa('')}>
                    <Ionicons name="close-circle" size={18} color="#B0BEC5" />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* CHIPS */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipsContainer}
              contentContainerStyle={{ paddingRight: 20 }}
            >
              {categoriasDB.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.chip, categoriaAtiva === cat.id && styles.chipActive]}
                  onPress={() => mudarCategoria(cat.id)}
                >
                  <Text style={[styles.chipText, categoriaAtiva === cat.id && styles.chipTextActive]}>
                    {cat.description}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* ATALHO DO CARRINHO / FILTRO DE DATAS */}
            {(totalItensCarrinho > 0 || temDatasSelecionadas) && (
              <TouchableOpacity
                style={styles.legendaReservaContainer}
                onPress={() => router.push('/fazer-reserva')}
                activeOpacity={0.75}
              >
                <Ionicons
                  name={totalItensCarrinho > 0 ? 'cart-outline' : 'calendar-outline'}
                  size={20}
                  color="#00695C"
                  style={{ marginRight: 10 }}
                />
                <Text style={styles.legendaReservaTexto}>
                  {totalItensCarrinho > 0 && temDatasSelecionadas
                    ? `${totalItensCarrinho} ${totalItensCarrinho === 1 ? 'equipamento' : 'equipamentos'} no carrinho · ${formatarDataPt(dataInicioReserva)} a ${formatarDataPt(dataFimReserva)}`
                    : totalItensCarrinho > 0
                    ? `${totalItensCarrinho} ${totalItensCarrinho === 1 ? 'equipamento' : 'equipamentos'} no carrinho · Toca para escolher as datas`
                    : `A filtrar disponibilidade de ${formatarDataPt(dataInicioReserva)} a ${formatarDataPt(dataFimReserva)}`}
                </Text>
                <Ionicons name="chevron-forward" size={16} color="#00695C" style={{ marginLeft: 8 }} />
              </TouchableOpacity>
            )}

            {loadingInitial && <ActivityIndicator size="small" color="#065294" style={{ marginVertical: 15 }} />}

            {/* DESTAQUES (KITS) */}
            {destaquesKits.length > 0 && pesquisa.length === 0 && (
              <>
                <Text style={styles.sectionTitle}>EM DESTAQUE (KITS)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.destaquesContainer}>
                  {destaquesKits.map((kit) => {
                    const qtdKit = Number(kit.item_unities_count ?? kit.kit_unities_count ?? 0);
                    const podeReservarKit = qtdKit > 0 && temPrecoDefinido(kit.price_day);
                    const noCarrinhoKit = reserva.itens.find(
                      (i) => Number(i.id) === Number(kit.id) && Boolean(i.is_kit)
                    );

                    return (
                      <TouchableHighlight
                        key={kit.id}
                        underlayColor="#F5F5F5"
                        style={{ borderRadius: 16, marginRight: 15 }}
                        onPress={() => router.push(`/detalhes/${kit.id}?tipo=kit`)}
                      >
                        <View style={[styles.cardDestaque, { marginRight: 0 }]}>
                          {kit.image ? (
                            <Image source={{ uri: obterUrlImagem(kit.image) }} style={styles.imagemDestaqueMock} />
                          ) : (
                            <View
                              style={[
                                styles.imagemDestaqueMock,
                                { justifyContent: 'center', alignItems: 'center', backgroundColor: '#F5F5F5' },
                              ]}
                            >
                              <Ionicons name="camera-outline" size={30} color="#B0BEC5" />
                            </View>
                          )}
                          <Text style={styles.cardTitulo} numberOfLines={1}>
                            {kit.nome || kit.name}
                          </Text>
                          <Text style={styles.textoPreco}>
                            {temPrecoDefinido(kit.price_day)
                              ? `${Number(kit.price_day).toFixed(2)}€ / dia`
                              : 'Não definido'}
                          </Text>
                          <View style={styles.destaqueRodape}>
                            <BadgeDisponibilidade quantidade={qtdKit} />
                            {podeReservarKit && (
                              <TouchableOpacity
                                style={[styles.btnAddMini, noCarrinhoKit && styles.btnAddMiniAtivo]}
                                onPress={() => adicionarRapidoAoCarrinho(kit, true)}
                              >
                                <Ionicons name={noCarrinhoKit ? 'checkmark' : 'add'} size={16} color="#FFF" />
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      </TouchableHighlight>
                    );
                  })}
                </ScrollView>
              </>
            )}

            <Text style={styles.sectionTitle}>
              {categoriaAtiva === 'Todos'
                ? 'TODOS OS EQUIPAMENTOS'
                : categoriaAtiva === 'Kits'
                ? 'TODOS OS KITS'
                : String(
                    categoriasDB.find((cat) => cat.id === categoriaAtiva)?.description || 'EQUIPAMENTOS FILTRADOS'
                  ).toUpperCase()}
            </Text>
          </View>
        }
        renderItem={({ item }: { item: any }) => {
          const isKit = categoriaAtiva === 'Kits' || item.is_kit === true;
          const qtdDisp = Number(
            isKit ? item.item_unities_count ?? item.kit_unities_count ?? 0 : item.item_unities_count ?? 0
          );
          const podeReservar = qtdDisp > 0 && temPrecoDefinido(item.price_day);
          const noCarrinho = reserva.itens.find(
            (i) => Number(i.id) === Number(item.id) && Boolean(i.is_kit) === isKit
          );

          return (
            <TouchableHighlight
              underlayColor="#F5F5F5"
              style={{ borderRadius: 16, marginHorizontal: 20, marginBottom: 12 }}
              onPress={() => router.push(`/detalhes/${item.id}?tipo=${isKit ? 'kit' : 'item'}`)}
            >
              <View style={styles.cardLista}>
                {item.image ? (
                  <Image source={{ uri: obterUrlImagem(item.image) }} style={styles.imagemListaMock} />
                ) : (
                  <View
                    style={[
                      styles.imagemListaMock,
                      { justifyContent: 'center', alignItems: 'center', backgroundColor: '#F5F5F5' },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={24} color="#B0BEC5" />
                  </View>
                )}

                <View style={styles.listaTextoInfo}>
                  <Text style={styles.cardTitulo} numberOfLines={1}>
                    {item.nome || item.name}
                  </Text>

                  {!isKit && item.model ? (
                    <Text style={styles.cardSubtitulo} numberOfLines={1}>
                      {item.model}
                    </Text>
                  ) : null}

                  <Text style={styles.textoPreco}>
                    {temPrecoDefinido(item.price_day)
                      ? `${Number(item.price_day).toFixed(2)}€ / dia`
                      : 'Não definido'}
                  </Text>
                </View>

                <View style={styles.acoesDireitaCard}>
                  <BadgeDisponibilidade quantidade={qtdDisp} />
                  {podeReservar && (
                    <TouchableOpacity
                      style={[styles.btnAddCard, noCarrinho && styles.btnAddCardAtivo]}
                      onPress={() => adicionarRapidoAoCarrinho(item, isKit)}
                    >
                      <Ionicons name="cart-outline" size={14} color="#FFF" />
                      <Text style={styles.btnAddCardText}>
                        {noCarrinho ? `${noCarrinho.quantidadeSelecionada}x` : 'Adicionar'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </TouchableHighlight>
          );
        }}
        onEndReached={aoChegarAoFimDaLista}
        onEndReachedThreshold={0.1}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={
          !loadingInitial ? (
            <Text style={{ textAlign: 'center', color: '#9E9E9E', marginTop: 20, paddingHorizontal: 20 }}>
              Nenhum equipamento encontrado com os filtros atuais.
            </Text>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#065294' },
  container: { paddingBottom: 100, backgroundColor: '#f4f7fc' },

  hero: {
    backgroundColor: '#065294',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  saudacao: { fontSize: 13, color: 'rgba(255,255,255,0.8)', fontWeight: '600' },
  nomeUtilizador: { fontSize: 22, fontWeight: '800', color: '#fff', maxWidth: 240 },
  avatarContainer: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  imageAvatar: { width: 46, height: 46, borderRadius: 23 },
  avatarText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },

  pesquisaContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    height: 50,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  pesquisaInput: { flex: 1, fontSize: 14, color: '#212121', height: '100%' },

  chipsContainer: { flexDirection: 'row', paddingLeft: 20, marginTop: 18 },
  chip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginRight: 8,
  },
  chipActive: { backgroundColor: '#065294', borderColor: '#065294' },
  chipText: { fontSize: 12.5, color: '#5a7a9a', fontWeight: '600' },
  chipTextActive: { color: '#fff' },

  textoPreco: { fontSize: 12, fontWeight: '700', color: '#065294' },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#8a9fb4',
    marginHorizontal: 20,
    marginTop: 22,
    marginBottom: 14,
    letterSpacing: 0.5,
  },

  destaquesContainer: { paddingLeft: 20 },
  cardDestaque: {
    width: 165,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 12,
    marginRight: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 10,
  },
  imagemDestaqueMock: { width: '100%', height: 100, backgroundColor: '#E8EAF6', borderRadius: 10, marginBottom: 10 },
  destaqueRodape: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  btnAddMini: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#00a385',
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnAddMiniAtivo: { backgroundColor: '#065294' },

  cardTitulo: { fontSize: 15, fontWeight: 'bold', color: '#212121', marginBottom: 4 },
  cardSubtitulo: { fontSize: 12, color: '#757575', marginBottom: 4 },
  cardLista: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 12,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  imagemListaMock: { width: 60, height: 60, backgroundColor: '#E8EAF6', borderRadius: 10, marginRight: 14 },
  listaTextoInfo: { flex: 1, justifyContent: 'center', marginRight: 8 },
  acoesDireitaCard: { alignItems: 'flex-end', gap: 8 },
  btnAddCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#00a385',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  btnAddCardAtivo: { backgroundColor: '#065294' },
  btnAddCardText: { color: '#FFF', fontSize: 11.5, fontWeight: '700' },

  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: 'bold' },

  legendaReservaContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 163, 133, 0.14)',
    marginHorizontal: 20,
    marginTop: 15,
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  legendaReservaTexto: {
    color: '#00695C',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    lineHeight: 18,
  },
});
