import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Calendar } from 'react-native-calendars';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReserva } from '../../../contexts/reservaContext';
import api, { API_URL } from '../../../services/api';

function obterCiclicaIdApi(isCiclica: boolean, diaCiclico: number | null): number {
  if (isCiclica && diaCiclico !== null && diaCiclico !== undefined) {
    return Number(diaCiclico) + 2;
  }
  return 1;
}

function construirDiasEscolhidos(
  dataInicio: string,
  dataFim: string,
  isCiclica: boolean,
  diaCiclico: number | null
): Set<string> {
  const conjunto = new Set<string>();
  if (!dataInicio || !dataFim || dataInicio > dataFim) return conjunto;
  const atual = new Date(`${dataInicio}T00:00:00Z`);
  const fim = new Date(`${dataFim}T00:00:00Z`);
  if (isNaN(atual.getTime()) || isNaN(fim.getTime())) return conjunto;

  while (atual <= fim) {
    const iso = atual.toISOString().slice(0, 10);
    if (!isCiclica || diaCiclico === null || atual.getUTCDay() === Number(diaCiclico)) {
      conjunto.add(iso);
    }
    atual.setUTCDate(atual.getUTCDate() + 1);
  }
  return conjunto;
}

export default function DetalhesEquipamento() {
  const { id, tipo } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { adicionarItem, temDatasSelecionadas, reserva } = useReserva();
  const dataInicioReserva = reserva.dataInicio;
  const dataFimReserva = reserva.dataFim;
  const isCiclicaReserva = reserva.isCiclica;
  const diaCiclicoReserva = reserva.diaCiclico;
  const itensCarrinho = reserva.itens;

  const [item, setItem] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [datasOcupadas, setDatasOcupadas] = useState<Record<string, { ocupado: number; esgotado: boolean }>>({});
  const [totalUnidades, setTotalUnidades] = useState(0);
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null);
  const [quantidadeSelecionada, setQuantidadeSelecionada] = useState(1);

  useEffect(() => {
    let active = true;

    const carregar = async () => {
      try {
        setLoading(true);
        const tipoParam = tipo || 'item';
        const ciclicaId = obterCiclicaIdApi(isCiclicaReserva, diaCiclicoReserva);

        let endpoint = `/item/${id}?tipo=${tipoParam}`;
        if (temDatasSelecionadas) {
          endpoint += `&start_date=${dataInicioReserva}&end_date=${dataFimReserva}&ciclica_id=${ciclicaId}`;
        }

        const response = await api.get(endpoint);

        if (active && response.data.status === 'success') {
          const dadosEquipamento = response.data.data;
          setItem(dadosEquipamento);

          if (dadosEquipamento) {
            const itemNoCarrinho = itensCarrinho.find(
              (i) => Number(i.id) === Number(dadosEquipamento.id) && Boolean(i.is_kit) === Boolean(dadosEquipamento.is_kit)
            );
            const maxDisp = Math.max(1, Number(dadosEquipamento.quantidade) || 1);
            if (itemNoCarrinho) {
              setQuantidadeSelecionada(Math.min(itemNoCarrinho.quantidadeSelecionada, maxDisp));
            } else {
              setQuantidadeSelecionada(1);
            }
          }
        }

        try {
          const datasResponse = await api.get(`/item/${id}/datas-esgotadas?tipo=${tipoParam}`);
          if (active && datasResponse.data.status === 'success') {
            setDatasOcupadas(datasResponse.data.data.dias || {});
            setTotalUnidades(datasResponse.data.data.total || 0);
          }
        } catch (err) {
          console.log('Aviso: Não foi possível carregar as datas do calendário', err);
        }
      } catch (error) {
        console.log('Erro ao carregar detalhes:', error);
      } finally {
        if (active) setLoading(false);
      }
    };

    carregar();
    return () => {
      active = false;
    };
  }, [
    id,
    tipo,
    temDatasSelecionadas,
    dataInicioReserva,
    dataFimReserva,
    isCiclicaReserva,
    diaCiclicoReserva,
    itensCarrinho,
  ]);

  const temPrecoValido = Boolean(
    item &&
      item.price_day !== null &&
      item.price_day !== undefined &&
      item.price_day !== 'Não definido' &&
      !isNaN(Number(item.price_day)) &&
      Number(item.price_day) > 0
  );
  const unidadesDisponiveis = Number(item?.quantidade ?? 0);
  const podeAdicionar = temPrecoValido && unidadesDisponiveis > 0;

  const itemJaNoCarrinho = item
    ? itensCarrinho.find(
        (i) => Number(i.id) === Number(item.id) && Boolean(i.is_kit) === Boolean(item.is_kit || tipo === 'kit')
      )
    : undefined;

  const handleAdicionarAoCarrinho = () => {
    if (!item) return;

    if (!temPrecoValido) {
      const msg = 'Este equipamento ainda não tem preço diário definido, por isso não pode ser reservado.';
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') window.alert(msg);
      } else {
        Alert.alert('Indisponível', msg);
      }
      return;
    }

    if (unidadesDisponiveis <= 0) {
      const msg = temDatasSelecionadas
        ? 'Este equipamento já está ocupado nas datas escolhidas no teu carrinho.'
        : 'Não existem unidades disponíveis deste equipamento.';
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') window.alert(msg);
      } else {
        Alert.alert('Indisponível', msg);
      }
      return;
    }

    adicionarItem(
      {
        ...item,
        is_kit: Boolean(item.is_kit || tipo === 'kit'),
      },
      quantidadeSelecionada
    );

    const acaoTexto = itemJaNoCarrinho ? 'atualizado no teu carrinho' : 'adicionado ao teu carrinho';

    if (Platform.OS === 'web') {
      const abrirCarrinho =
        typeof window !== 'undefined' &&
        window.confirm(`${item.nome} foi ${acaoTexto}.\n\nQueres ir para o carrinho escolher as datas e concluir?`);
      router.push(abrirCarrinho ? '/fazer-reserva' : '/catalogo');
      return;
    }

    Alert.alert('Carrinho atualizado', `${item.nome} foi ${acaoTexto}.`, [
      { text: 'Continuar no Catálogo', onPress: () => router.push('/catalogo') },
      { text: 'Ir para o Carrinho', onPress: () => router.push('/fazer-reserva') },
    ]);
  };

  const diasEscolhidos = construirDiasEscolhidos(
    dataInicioReserva,
    dataFimReserva,
    isCiclicaReserva,
    diaCiclicoReserva
  );

  const datasMarcadas: Record<string, any> = {};

  diasEscolhidos.forEach((data) => {
    datasMarcadas[data] = {
      customStyles: {
        container: { backgroundColor: '#E0F2F1', borderRadius: 6, borderWidth: 1, borderColor: '#00a385' },
        text: { color: '#00695C', fontWeight: 'bold' },
      },
    };
  });

  Object.entries(datasOcupadas).forEach(([data, info]) => {
    datasMarcadas[data] = {
      customStyles: {
        container: { backgroundColor: info.esgotado ? '#FFEBEE' : '#FFF8E1', borderRadius: 6 },
        text: { color: info.esgotado ? '#C62828' : '#B45309', fontWeight: 'bold' },
      },
    };
  });

  if (diaSelecionado) {
    datasMarcadas[diaSelecionado] = {
      customStyles: {
        container: { backgroundColor: '#065294', borderRadius: 6 },
        text: { color: '#FFF', fontWeight: 'bold' },
      },
    };
  }

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f4f7fc' }}>
        <ActivityIndicator size="large" color="#005596" />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f4f7fc', padding: 20 }}>
        <Text style={{ color: '#0d1f30', fontSize: 15, fontWeight: '600' }}>Equipamento não encontrado.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 20 }}>
          <Text style={{ color: '#005596', fontWeight: '700' }}>Voltar atrás</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const textoBotaoIndisponivel = !temPrecoValido
    ? 'Sem preço'
    : temDatasSelecionadas
    ? 'Ocupado nestas datas'
    : 'Esgotado';

  return (
    <View style={styles.containerPrincipal}>
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollArea}>
        <View style={styles.imageContainer}>
          <TouchableOpacity
            style={[styles.backButton, { top: Math.max(insets.top + 10, 40) }]}
            onPress={() => router.back()}
          >
            <Ionicons name="arrow-back" size={24} color="#FFF" />
          </TouchableOpacity>

          {item.image ? (
            <Image
              source={{ uri: `${API_URL}/${item.image.startsWith('/') ? item.image.slice(1) : item.image}` }}
              style={styles.coverImage}
            />
          ) : (
            <View style={[styles.coverImage, { backgroundColor: '#E0E0E0', justifyContent: 'center', alignItems: 'center' }]}>
              <Ionicons name="camera-outline" size={60} color="#9E9E9E" />
            </View>
          )}
        </View>

        <View style={styles.infoContainer}>
          <View style={styles.tituloRow}>
            <Text style={styles.nomeItem}>{item.nome || 'Equipamento'}</Text>
            <View style={[styles.badgeDisponivel, unidadesDisponiveis <= 0 && { backgroundColor: '#FFEBEE' }]}>
              <Text style={[styles.badgeText, unidadesDisponiveis <= 0 && { color: '#C62828' }]}>
                {unidadesDisponiveis <= 0
                  ? temDatasSelecionadas
                    ? 'Ocupado'
                    : 'Esgotado'
                  : `${unidadesDisponiveis} ${unidadesDisponiveis === 1 ? 'unid.' : 'unid.'}`}
              </Text>
            </View>
          </View>

          {!(item.is_kit === true || tipo === 'kit') && item.model && (
            <Text style={styles.modeloItem}>Modelo: {item.model}</Text>
          )}

          {itemJaNoCarrinho && (
            <View style={styles.noCarrinhoBadge}>
              <Ionicons name="cart" size={15} color="#00695C" />
              <Text style={styles.noCarrinhoTexto}>
                Já tens {itemJaNoCarrinho.quantidadeSelecionada}{' '}
                {itemJaNoCarrinho.quantidadeSelecionada === 1 ? 'unidade' : 'unidades'} no carrinho
              </Text>
            </View>
          )}

          <View style={styles.divider} />

          <View style={styles.detalheRow}>
            <Ionicons name="folder-open-outline" size={20} color="#546E7A" />
            <Text style={styles.detalheTexto}>Categoria: {item.categoria || 'Geral'}</Text>
          </View>

          <View style={styles.detalheRow}>
            <Ionicons name="information-circle-outline" size={20} color="#546E7A" />
            <Text style={styles.detalheTexto}>Observação: {item.observacao || 'Sem observações'}</Text>
          </View>

          <Text style={styles.seccaoTitulo}>
            {item.is_kit === true || tipo === 'kit' ? 'Descrição' : 'Acessórios'}
          </Text>
          <Text style={styles.descricaoTexto}>{item.acessorios || 'Sem informações adicionais.'}</Text>

          {(item.is_kit === true || tipo === 'kit') && Array.isArray(item.componentes) && item.componentes.length > 0 && (
            <>
              <Text style={[styles.seccaoTitulo, { marginTop: 18 }]}>O que vem neste kit</Text>
              <View style={styles.kitLista}>
                {item.componentes.map((comp: any, idx: number) => (
                  <View key={`comp-${idx}`} style={styles.kitLinha}>
                    <Ionicons name="checkmark-circle-outline" size={16} color="#00a385" />
                    <Text style={styles.kitLinhaNome}>{comp.nome}</Text>
                    {comp.model ? <Text style={styles.kitLinhaModelo}>({comp.model})</Text> : null}
                  </View>
                ))}
              </View>
            </>
          )}

          <View style={styles.divider} />
          <Text style={styles.seccaoTitulo}>Disponibilidade</Text>
          <Text style={styles.ajudaCalendario}>
            Consulta os dias livres abaixo. Podes adicionar já ao carrinho e escolher as datas da reserva no carrinho.
          </Text>

          <View style={styles.calendarioContainer}>
            <Calendar
              markingType="custom"
              markedDates={datasMarcadas}
              minDate={new Date().toISOString().split('T')[0]}
              onDayPress={(day) => setDiaSelecionado(day.dateString)}
              theme={{
                calendarBackground: '#ffffff',
                dayTextColor: '#212121',
                monthTextColor: '#0d1f30',
                textDisabledColor: '#B0BEC5',
                todayTextColor: '#005596',
                arrowColor: '#005596',
                textMonthFontWeight: 'bold',
              }}
            />
          </View>
          <View style={styles.legendaRow}>
            <View style={[styles.legendaDot, { backgroundColor: '#FFEBEE', borderColor: '#C62828' }]} />
            <Text style={styles.legendaTexto}>Esgotado</Text>
            <View style={[styles.legendaDot, { backgroundColor: '#FFF8E1', borderColor: '#B45309', marginLeft: 14 }]} />
            <Text style={styles.legendaTexto}>Parcialmente reservado</Text>
            {temDatasSelecionadas && (
              <>
                <View style={[styles.legendaDot, { backgroundColor: '#E0F2F1', borderColor: '#00a385', marginLeft: 14 }]} />
                <Text style={styles.legendaTexto}>Período escolhido</Text>
              </>
            )}
          </View>

          {diaSelecionado && (() => {
            const info = datasOcupadas[diaSelecionado];
            const ocupado = info?.ocupado || 0;
            const livres = Math.max(0, totalUnidades - ocupado);
            return (
              <View style={styles.infoDiaCard}>
                <Text style={styles.infoDiaData}>{diaSelecionado.split('-').reverse().join('/')}</Text>
                {totalUnidades <= 0 || (info && info.esgotado) ? (
                  <Text style={[styles.infoDiaTexto, { color: '#C62828', fontWeight: '600' }]}>
                    Ocupado / sem unidades disponíveis neste dia
                  </Text>
                ) : info ? (
                  <Text style={styles.infoDiaTexto}>
                    {ocupado} de {totalUnidades} reservadas · {livres} {livres === 1 ? 'disponível' : 'disponíveis'}
                  </Text>
                ) : (
                  <Text style={[styles.infoDiaTexto, { color: '#2E7D32' }]}>
                    Totalmente disponível ({totalUnidades} {totalUnidades === 1 ? 'unidade' : 'unidades'})
                  </Text>
                )}
              </View>
            );
          })()}

          <View style={{ height: 140 }} />
        </View>
      </ScrollView>

      {/* Barra inferior: adicionar diretamente ao carrinho como na Web */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 10, 20) }]}>
        <View style={{ flexShrink: 1, marginRight: 10 }}>
          <Text style={styles.precoLabel}>Preço por dia</Text>
          <Text style={styles.precoValor}>
            {temPrecoValido ? `${Number(item.price_day).toFixed(2)} €` : 'Não definido'}
          </Text>
        </View>

        {podeAdicionar ? (
          <View style={styles.containerAcoesReserva}>
            <View style={styles.stepperContainer}>
              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => setQuantidadeSelecionada((q) => Math.max(1, q - 1))}
              >
                <Ionicons name="remove" size={18} color="#065294" />
              </TouchableOpacity>
              <Text style={styles.stepperValue}>{quantidadeSelecionada}</Text>
              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => setQuantidadeSelecionada((q) => Math.min(unidadesDisponiveis, q + 1))}
              >
                <Ionicons name="add" size={18} color="#065294" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.btnReservar} onPress={handleAdicionarAoCarrinho}>
              <Ionicons name="cart-outline" size={19} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={styles.btnReservarText}>{itemJaNoCarrinho ? 'Atualizar' : 'Adicionar'}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.btnIndisponivel}>
            <Ionicons name="ban-outline" size={17} color="#C62828" style={{ marginRight: 6 }} />
            <Text style={styles.btnIndisponivelText}>{textoBotaoIndisponivel}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  containerPrincipal: { flex: 1, backgroundColor: '#FFF' },
  scrollArea: { flex: 1 },
  imageContainer: { width: '100%', height: 320, position: 'relative' },
  coverImage: { width: '100%', height: '100%' },
  backButton: {
    position: 'absolute',
    left: 20,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoContainer: {
    padding: 20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: '#FFF',
    marginTop: -30,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
  },
  tituloRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  nomeItem: { fontSize: 22, fontWeight: 'bold', color: '#212121', flex: 1, marginRight: 10 },
  badgeDisponivel: { backgroundColor: '#E8F5E9', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  badgeText: { color: '#2E7D32', fontWeight: 'bold', fontSize: 12 },
  modeloItem: { fontSize: 16, color: '#757575', marginBottom: 6 },
  noCarrinhoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(0, 163, 133, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 6,
  },
  noCarrinhoTexto: { fontSize: 12.5, fontWeight: '700', color: '#00695C' },
  divider: { height: 1, backgroundColor: '#EEEEEE', marginVertical: 18 },
  detalheRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  detalheTexto: { fontSize: 15, color: '#424242', marginLeft: 10, flex: 1 },
  seccaoTitulo: { fontSize: 18, fontWeight: 'bold', color: '#212121', marginBottom: 8, marginTop: 8 },
  descricaoTexto: { fontSize: 15, color: '#616161', lineHeight: 22 },
  kitLista: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, gap: 8, borderWidth: 1, borderColor: '#EEF2F6' },
  kitLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  kitLinhaNome: { fontSize: 14, fontWeight: '600', color: '#0d1f30' },
  kitLinhaModelo: { fontSize: 13, color: '#5a7590' },
  ajudaCalendario: { fontSize: 13, color: '#5a7590', lineHeight: 18, marginBottom: 6 },
  calendarioContainer: { borderWidth: 1, borderColor: '#EEEEEE', borderRadius: 12, overflow: 'hidden', marginTop: 8 },

  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFF',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    elevation: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
  },
  precoLabel: { fontSize: 12, color: '#757575', marginBottom: 2 },
  precoValor: { fontSize: 19, fontWeight: 'bold', color: '#065294' },

  containerAcoesReserva: { flexDirection: 'row', alignItems: 'center' },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7F9',
    borderWidth: 1,
    borderColor: '#E0E6ED',
    borderRadius: 10,
    padding: 4,
    marginRight: 10,
  },
  stepperBtn: {
    width: 30,
    height: 30,
    backgroundColor: '#FFF',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  stepperValue: { fontSize: 15, fontWeight: 'bold', color: '#212121', paddingHorizontal: 12 },

  btnReservar: {
    backgroundColor: '#00a385',
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    height: 44,
  },
  btnReservarText: { color: '#FFF', fontSize: 14.5, fontWeight: 'bold' },
  btnIndisponivel: {
    backgroundColor: '#FFEBEE',
    borderWidth: 1,
    borderColor: '#FFCDD2',
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnIndisponivelText: { color: '#C62828', fontSize: 13.5, fontWeight: '700' },
  legendaDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFEBEE',
    borderWidth: 1,
    borderColor: '#C62828',
    marginRight: 6,
  },
  legendaTexto: { fontSize: 12.5, color: '#5a7590', textAlign: 'center' },
  legendaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 14, flexWrap: 'wrap', rowGap: 6 },
  infoDiaCard: { backgroundColor: '#FFF', borderRadius: 12, padding: 14, marginTop: 14, borderWidth: 1, borderColor: '#EEEEEE' },
  infoDiaData: { fontSize: 14, fontWeight: 'bold', color: '#065294', marginBottom: 4 },
  infoDiaTexto: { fontSize: 14, color: '#424242' },
});
