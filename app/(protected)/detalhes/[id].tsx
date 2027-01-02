import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Calendar } from 'react-native-calendars';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReserva } from '../../../contexts/reservaContext';
import api, { API_URL } from '../../../services/api';


interface ItemCarrinho {
  id: string | number;
  is_kit: boolean;
  quantidadeSelecionada: number;
}

interface Reserva {
  dataInicio: string;
  dataFim: string;
  itens: ItemCarrinho[];
}

interface ContextoReservaProps {
  adicionarItem: (item: any, quantidade: number) => void;
  temReservaAtiva: boolean;
  reserva: Reserva;
}

export default function DetalhesEquipamento() {
  const { id, tipo } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  
  // CONSUMIR O ESTADO GLOBAL DA RESERVA
  const { adicionarItem, temReservaAtiva, reserva } = useReserva() as ContextoReservaProps;
  
  const [item, setItem] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [datasOcupadas, setDatasOcupadas] = useState<Record<string, { ocupado: number; esgotado: boolean }>>({});
  const [totalUnidades, setTotalUnidades] = useState(0);
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null);
  
  // Estado local para controlar a quantidade que o utilizador quer levar
  const [quantidadeSelecionada, setQuantidadeSelecionada] = useState(1);


  useEffect(() => {
    let active = true;

    const carregar = async () => {
      try {
        const tipoParam = tipo || 'item';

        let endpoint = `/item/${id}?tipo=${tipoParam}`;
        if (temReservaAtiva) {
          endpoint += `&start_date=${reserva.dataInicio}&end_date=${reserva.dataFim}`;
        }

        const response = await api.get(endpoint);

        if (active && response.data.status === 'success') {
          const dadosEquipamento = response.data.data;
          setItem(dadosEquipamento);
          if (dadosEquipamento && temReservaAtiva) {
            const itemNoCarrinho = reserva.itens.find(
              (i: ItemCarrinho) => i.id === dadosEquipamento.id && i.is_kit === dadosEquipamento.is_kit
            );
            if (itemNoCarrinho) {
              setQuantidadeSelecionada(itemNoCarrinho.quantidadeSelecionada);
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
  }, [id, tipo, temReservaAtiva, reserva.dataInicio, reserva.dataFim, reserva.itens]);

  const handleAdicionarAoCarrinho = () => {
    if (item.quantidade === 0) {
      if (Platform.OS === 'web') {
        window.alert('Não existem unidades disponíveis deste equipamento para as datas selecionadas.');
      } else {
        Alert.alert('Indisponível', 'Não existem unidades disponíveis deste equipamento para as datas selecionadas.');
      }
      return;
    }

    // Adiciona o item com a quantidade escolhida ao Contexto Global
    adicionarItem(item, quantidadeSelecionada);

    if (Platform.OS === 'web') {
      const verReserva = window.confirm(
        `${item.nome} adicionado à tua reserva.\n\nQueres abrir a reserva agora?`
      );
      router.push(verReserva ? '/fazer-reserva' : '/catalogo');
      return;
    }
    
    Alert.alert(
      'Adicionado!', 
      `${item.nome} adicionado à tua reserva.`,
      [
        { text: 'Continuar a Escolher', onPress: () => router.push('/catalogo') },
        { text: 'Ver Reserva', onPress: () => router.push('/fazer-reserva') }
      ]
    );
  };

  
  const datasMarcadas: any = Object.entries(datasOcupadas).reduce((acc: any, [data, info]: any) => {
    acc[data] = {
      customStyles: {
        container: { backgroundColor: info.esgotado ? '#FFEBEE' : '#FFF8E1', borderRadius: 6 },
        text: { color: info.esgotado ? '#c62828' : '#F57F17', fontWeight: 'bold' },
      },
    };
    return acc;
  }, {});

  // realça o dia selecionado
  if (diaSelecionado) {
    datasMarcadas[diaSelecionado] = {
      customStyles: {
        container: { backgroundColor: '#1A237E', borderRadius: 6 },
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
            <Image source={{ uri: `${API_URL}/${item.image}` }} style={styles.coverImage} />
          ) : (
            <View style={[styles.coverImage, { backgroundColor: '#E0E0E0', justifyContent: 'center', alignItems: 'center' }]}>
              <Ionicons name="camera-outline" size={60} color="#9E9E9E" />
            </View>
          )}
        </View>

          <View style={styles.infoContainer}>
          <View style={styles.tituloRow}>
            <Text style={styles.nomeItem}>{item.nome || 'Equipamento'}</Text>
            <View style={[styles.badgeDisponivel, item.quantidade === 0 && { backgroundColor: '#FFEBEE' }]}>
              <Text style={[
                styles.badgeText, 
                item.quantidade === 0 && { color: '#C62828' }
              ]}>
                {item.quantidade === 0 ? 'Esgotado' : `${item.quantidade} Unid.`}
              </Text>
            </View>
          </View>
          
          {/* APENAS EXIBE O MODELO SE NÃO FOR KIT E SE EXISTIR VALOR */}
          {!(item.is_kit === true || tipo === 'kit') && item.model && (
            <Text style={styles.modeloItem}>Modelo: {item.model}</Text>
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

          {/* MUDANÇA DINÂMICA DO TÍTULO DA SECÇÃO */}
          <Text style={styles.seccaoTitulo}>
            {(item.is_kit === true || tipo === 'kit') ? 'Descrição' : 'Acessórios'}
          </Text>
          <Text style={styles.descricaoTexto}>{item.acessorios || 'Sem informações adicionais.'}</Text>

          <View style={styles.divider} />
          <Text style={styles.seccaoTitulo}>Disponibilidade</Text>
          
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
            <View style={[styles.legendaDot, { backgroundColor: '#FFEBEE', borderColor: '#c62828' }]} />
            <Text style={styles.legendaTexto}>Esgotado</Text>
            <View style={[styles.legendaDot, { backgroundColor: '#FFF8E1', borderColor: '#F57F17', marginLeft: 16 }]} />
            <Text style={styles.legendaTexto}>Parcialmente reservado</Text>
          </View>

          {diaSelecionado && (() => {
            const info = datasOcupadas[diaSelecionado];
            const ocupado = info?.ocupado || 0;
            const livres = Math.max(0, totalUnidades - ocupado);
            return (
              <View style={styles.infoDiaCard}>
                <Text style={styles.infoDiaData}>{diaSelecionado.split('-').reverse().join('/')}</Text>
                {info ? (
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

      {/* --- BOTTOM BAR INTELIGENTE --- */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 10, 20) }]}>
  <View>
    <Text style={styles.precoLabel}>Preço Estimado</Text>
    <Text style={styles.precoValor}>
      {item.price_day && item.price_day !== 'Não definido' 
        ? `${item.price_day} € / dia` 
        : 'Não definido'}
    </Text>
  </View>
        {temReservaAtiva ? (
          // INTERFACE SE TIVER RESERVA ATIVA: SELETOR + BOTAO ADICIONAR
          <View style={styles.containerAcoesReserva}>
            <View style={styles.stepperContainer}>
              <TouchableOpacity 
                style={styles.stepperBtn} 
                onPress={() => setQuantidadeSelecionada(q => Math.max(1, q - 1))}
              >
                <Ionicons name="remove" size={18} color="#065294" />
              </TouchableOpacity>
              <Text style={styles.stepperValue}>{quantidadeSelecionada}</Text>
              <TouchableOpacity 
                style={styles.stepperBtn} 
                onPress={() => setQuantidadeSelecionada(q => Math.min(item.quantidade, q + 1))}
              >
                <Ionicons name="add" size={18} color="#065294" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.btnReservar} onPress={handleAdicionarAoCarrinho}>
              <Ionicons name="add-circle-outline" size={20} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={styles.btnReservarText}>Adicionar</Text>
            </TouchableOpacity>
          </View>
        ) : (
          // SE NÃO HOUVER RESERVA, BOTÃO SIMPLES QUE LEMBRA QUE É PRECISO DEFINIR DATAS
          <TouchableOpacity 
            style={styles.btnReservar} 
            onPress={() => {
              if (Platform.OS === 'web') {
                const irReservar = typeof window !== 'undefined' && window.confirm(
                  'Para requisitar este equipamento, inicia primeiro uma reserva indicando o período.\n\nQueres ir para Reservar agora?'
                );
                if (irReservar) router.push('/fazer-reserva');
                return;
              }
              Alert.alert('Nova Reserva', 'Para requisitar este equipamento, inicia primeiro uma reserva indicando o período.', [
                { text: 'Ir para Reservar', onPress: () => router.push('/fazer-reserva') },
                { text: 'Cancelar', style: 'cancel' }
              ]);
            }}
          >
            <Text style={styles.btnReservarText}>Fazer Reserva</Text>
          </TouchableOpacity>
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
  backButton: { position: 'absolute', left: 20, zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  infoContainer: { padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FFF', marginTop: -30, elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.1, shadowRadius: 10 },
  tituloRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  nomeItem: { fontSize: 22, fontWeight: 'bold', color: '#212121', flex: 1, marginRight: 10 },
  badgeDisponivel: { backgroundColor: '#E8F5E9', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  badgeText: { color: '#2E7D32', fontWeight: 'bold', fontSize: 12 },
  modeloItem: { fontSize: 16, color: '#757575', marginBottom: 10 },
  divider: { height: 1, backgroundColor: '#EEEEEE', marginVertical: 20 },
  detalheRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  detalheTexto: { fontSize: 15, color: '#424242', marginLeft: 10, flex: 1 },
  seccaoTitulo: { fontSize: 18, fontWeight: 'bold', color: '#212121', marginBottom: 10, marginTop: 10 },
  descricaoTexto: { fontSize: 15, color: '#616161', lineHeight: 22 },
  calendarioContainer: { borderWidth: 1, borderColor: '#EEEEEE', borderRadius: 12, overflow: 'hidden', marginTop: 10 },
  calendarioNota: { fontSize: 13, color: '#9E9E9E', textAlign: 'center', marginTop: 15, fontStyle: 'italic' },
  
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#FFF', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 15, borderTopWidth: 1, borderTopColor: '#EEEEEE', elevation: 15, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.1, shadowRadius: 10 },
  precoLabel: { fontSize: 13, color: '#757575', marginBottom: 2 },
  precoValor: { fontSize: 20, fontWeight: 'bold', color: '#065294' },
  
  containerAcoesReserva: { flexDirection: 'row', alignItems: 'center' },
  stepperContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F7F9', borderWidth: 1, borderColor: '#E0E6ED', borderRadius: 10, padding: 4, marginRight: 12 },
  stepperBtn: { width: 32, height: 32, backgroundColor: '#FFF', borderRadius: 8, justifyContent: 'center', alignItems: 'center', elevation: 1, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 2 },
  stepperValue: { fontSize: 16, fontWeight: 'bold', color: '#212121', paddingHorizontal: 15 },
  
  btnReservar: { backgroundColor: '#065294', flexDirection: 'row', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12, alignItems: 'center', height: 44 },
  btnReservarText: { color: '#FFF', fontSize: 15, fontWeight: 'bold' },
  legendaContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 15 },
  legendaDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#FFEBEE', borderWidth: 1, borderColor: '#c62828', marginRight: 8 },
  legendaTexto: { fontSize: 13, color: '#757575', textAlign: 'center' },
  legendaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 14, flexWrap: 'wrap' },
  infoDiaCard: { backgroundColor: '#FFF', borderRadius: 12, padding: 14, marginTop: 14, borderWidth: 1, borderColor: '#EEEEEE' },
  infoDiaData: { fontSize: 14, fontWeight: 'bold', color: '#1A237E', marginBottom: 4 },
  infoDiaTexto: { fontSize: 14, color: '#424242' },
});