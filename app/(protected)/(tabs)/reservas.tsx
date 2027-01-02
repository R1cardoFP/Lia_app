import ErroConexao from '@/components/ErroConexao';
import api from "@/services/api";
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type LinhaItemHistorico = {
  quantity?: number;
  item?: { nome?: string | null } | null;
};

type LinhaKitHistorico = {
  quantity?: number;
  kit?: { name?: string | null } | null;
};

type Reserva = {
  id: number;
  reserve_state_id: number; 
  start_date: string;    
  end_date: string;      
  description?: string | null;
  item_name?: string;    
  item_reserves?: LinhaItemHistorico[];
  kit_reserves?: LinhaKitHistorico[];
  reserve_state?: { name?: string; description?: string } | null; 
};

function obterResumoEquipamentos(r: Reserva): string {
  const nomes: string[] = [];

  for (const kr of r.kit_reserves ?? []) {
    const nomeKit = kr.kit?.name?.trim();
    if (nomeKit) {
      const qtd = Number(kr.quantity ?? 1);
      nomes.push(qtd > 1 ? `${qtd} × ${nomeKit}` : nomeKit);
    }
  }

  for (const ir of r.item_reserves ?? []) {
    const nomeItem = ir.item?.nome?.trim();
    if (nomeItem) {
      const qtd = Number(ir.quantity ?? 1);
      nomes.push(qtd > 1 ? `${qtd} × ${nomeItem}` : nomeItem);
    }
  }

  if (nomes.length === 1) return nomes[0];
  if (nomes.length > 1) {
    const ultimo = nomes[nomes.length - 1];
    return `${nomes.slice(0, -1).join(', ')} e ${ultimo}`;
  }

  return r.item_name?.trim() || r.description?.trim() || `Reserva n.º ${r.id}`;
}

export default function Reservas() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [filtro, setFiltro] = useState('Todas');
  const [erroConexao, setErroConexao] = useState(false);

  const fetchReservas = useCallback(async () => {
    try {
      setErroConexao(false);
      const response = await api.get('/reservas/historico');
      if (response.data.status === 'success') {
        setReservas(response.data.data);
      }
    } catch (error: any) {
      console.log("Erro ao ir buscar as reservas:", error.response?.data || error.message);
      setErroConexao(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchReservas();
    }, [fetchReservas])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchReservas();
  };

  
  const getStatusStyles = (stateId: number) => {
    switch (stateId) {
      case 1:
        return { grupo: 'Ativas', texto: 'Pendente', sc: '#ECEFF1', tc: '#455A64' };
      case 2:
        return { grupo: 'Ativas', texto: 'Autorizada', sc: '#E8F5E9', tc: '#2E7D32' };
      case 3:
        return { grupo: 'Não autorizadas', texto: 'Não autorizada', sc: '#FFEBEE', tc: '#C62828' };
      case 4:
        return { grupo: 'Ativas', texto: 'Em atraso', sc: '#FFEBEE', tc: '#C62828' };
      case 5:
        return { grupo: 'Concluídas', texto: 'Concluída', sc: '#E8F5E9', tc: '#2E7D32' };
      case 6:
        return { grupo: 'Concluídas', texto: 'Concluída fora de prazo', sc: '#FFF8E1', tc: '#B45309' };
      case 7:
        return { grupo: 'Ativas', texto: 'Material entregue', sc: '#E8F5E9', tc: '#2E7D32' };
      case 8:
        return { grupo: 'Concluídas', texto: 'Devolvido', sc: '#E8F5E9', tc: '#2E7D32' };
      case 9:
        return { grupo: 'Concluídas', texto: 'Devolvido fora de prazo', sc: '#FFF8E1', tc: '#B45309' };
      case 10:
        return { grupo: 'Canceladas', texto: 'Cancelada', sc: '#ECEFF1', tc: '#455A64' };
      default:
        return { grupo: 'Todas', texto: 'Desconhecido', sc: '#ECEFF1', tc: '#455A64' };
    }
  };
  const formatarDataLateral = (dataString: string) => {
    if (!dataString) return { dia: '00', mes: '---' };
    const data = new Date(dataString);
    if (isNaN(data.getTime())) return { dia: '00', mes: '---' };

    const dia = data.getDate().toString().padStart(2, '0');
    const meses = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    const mes = meses[data.getMonth()];

    return { dia, mes };
  };

  const formatarPeriodoTexto = (start: string, end: string) => {
    if (!start || !end) return 'Data indefinida';
    const dStart = new Date(start);
    const dEnd = new Date(end);
    
    if (isNaN(dStart.getTime()) || !dEnd.getTime()) return 'Data inválida';

    const mesesExtenso = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    
    if (dStart.getMonth() === dEnd.getMonth()) {
      return `${dStart.getDate()}–${dEnd.getDate()} ${mesesExtenso[dStart.getMonth()]} ${dStart.getFullYear()}`;
    }
    
    return `${dStart.getDate()} ${mesesExtenso[dStart.getMonth()]} – ${dEnd.getDate()} ${mesesExtenso[dEnd.getMonth()]}`;
  };

  const reservasFiltradas = reservas.filter(r => {
    const ui = getStatusStyles(r.reserve_state_id);
    return filtro === 'Todas' || ui.grupo === filtro;
  });

  const totalReservas = reservas.length;
  const ativasAgora = reservas.filter(r => getStatusStyles(r.reserve_state_id).grupo === 'Ativas').length;

  if (erroConexao && !loading) {
    return (
      <ErroConexao 
        onTentarNovamente={() => {
          setLoading(true);
          fetchReservas();
        }} 
      />
    );
  }

  if (loading) {
    return (
      <View style={styles.containerLoading}>
        <ActivityIndicator size="large" color="#065294" />
      </View>
    );
  }

  

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* Header Fixo fora do Scroll para colar no topo */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Reservas</Text>
        <Text style={styles.headerSubtitle}>Histórico de requisições</Text>
        
        {/* Filtros / Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsContainer} >
          {['Todas', 'Ativas', 'Concluídas', 'Não autorizadas', 'Canceladas'].map((filtroOpcao) => (
            <TouchableOpacity 
              key={filtroOpcao} 
              style={[styles.chip, filtro === filtroOpcao && styles.chipActive]} 
              onPress={() => setFiltro(filtroOpcao)}
            >
              <Text style={[styles.chipText, filtro === filtroOpcao && styles.chipTextActive]}>{filtroOpcao}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Conteúdo em Scroll com o fundo azul correto */}
      <View style={styles.corpoConteudo}>
        <ScrollView 
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 90 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#065294']} />
          }
        >
          {/* Cards de Estatísticas Reais */}
          <View style={styles.statsContainer}>
            <View style={[styles.statCard, styles.bgTotal]}>
              <Text style={styles.statNumber}>{totalReservas}</Text>
              <Text style={styles.statLabel}>Total de reservas</Text>
            </View>
            <View style={[styles.statCard, styles.bgAtivas]}>
              <Text style={styles.statNumber}>{ativasAgora}</Text>
              <Text style={styles.statLabel}>Ativas agora</Text>
            </View>
          </View>

          {/* Lista de Requisições */}
          <View style={styles.listaContainer}>
            <Text style={styles.listaTitle}>TODAS AS REQUISIÇÕES</Text>
            
            {reservasFiltradas.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>Nenhuma reserva encontrada para este filtro.</Text>
              </View>
            ) : (
              reservasFiltradas.map((r) => {
                const uiStatus = getStatusStyles(r.reserve_state_id);
                const { dia, mes } = formatarDataLateral(r.start_date);
                const periodoTexto = formatarPeriodoTexto(r.start_date, r.end_date);

                return (
                  <TouchableOpacity 
                    key={r.id} 
                    style={styles.itemCard}
                    onPress={() => router.push(`/(protected)/verReserva/${r.id}`)}
                  >
                    {/* Bloco de Data Dinâmico */}
                    <View style={styles.dateBlock}>
                      <Text style={styles.dateMonth}>{mes}</Text>
                      <Text style={styles.dateDay}>{dia}</Text>
                    </View>

                    {/* Divisor vertical */}
                    <View style={styles.divider} />

                    {/* Informações da BD */}
                    <View style={styles.infoContainer}>
                      <Text style={styles.itemName} numberOfLines={1}>
                        {obterResumoEquipamentos(r)}
                      </Text>
                      <Text style={styles.itemDate}>{periodoTexto}</Text>
                    </View>

                    {/* Badge de Status Dinâmico */}
                    <View style={[styles.badge, { backgroundColor: uiStatus.sc }]}>
                      <Text style={[styles.badgeText, { color: uiStatus.tc }]}>{uiStatus.texto}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { 
    flex: 1, 
    backgroundColor: '#ffffff' // Força o topo da barra de estado a ser branco
  },
  header: { 
    backgroundColor: '#fff', 
    paddingHorizontal: 20, // Alinhamento lateral perfeito de 20px
    paddingTop: 20, 
    paddingBottom: 20 
  },
  corpoConteudo: {
    flex: 1,
    backgroundColor: '#f4f7fc' // Todo o resto do ecrã assume o azul claro
  },
  statsContainer: { 
    flexDirection: 'row', 
    gap: 10, 
    paddingHorizontal: 20, // Alinhado com os 20px do header
    paddingTop: 25,        // Espaço controlado idêntico ao do formulário
    paddingBottom: 14 
  },
  container: { 
    flex: 1, 
    backgroundColor: '#f4f7fc' 
  },
  containerLoading: { 
    flex: 1, 
    backgroundColor: '#f4f7fc', 
    justifyContent: 'center', 
    alignItems: 'center' 
  },

  headerTitle: { 
    fontSize: 22, 
    fontWeight: '800', 
    color: '#0d1f30' 
  },
  headerSubtitle: { 
    fontSize: 12, 
    color: '#7a94aa', 
    marginTop: 2 
  },
  chipsContainer: { 
    flexDirection: 'row', 
    marginTop: 12 
  },
  chip: { 
    paddingHorizontal: 14, 
    paddingVertical: 6, 
    borderRadius: 20, 
    backgroundColor: '#f0f3f8', 
    marginRight: 8 
  },
  chipActive: { 
    backgroundColor: '#065294' 
  },
  chipText: { 
    fontSize: 12, 
    color: '#5a7a9a', 
    fontWeight: '600' 
  },
  chipTextActive: { 
    color: '#fff' 
  },
  
  statCard: { 
    flex: 1, 
    borderRadius: 14, 
    padding: 14 
  },
  bgTotal: { 
    backgroundColor: '#065294' 
  },
  bgAtivas: { 
    backgroundColor: '#00a385' 
  },
  statNumber: { 
    fontSize: 26, 
    fontWeight: '800', 
    color: '#fff' 
  },
  statLabel: { 
    fontSize: 11, 
    color: 'rgba(255,255,255,0.7)', 
    marginTop: 2 
  },
  listaContainer: { 
    paddingHorizontal: 14, 
    paddingBottom: 30 
  },
  listaTitle: { 
    fontSize: 11, 
    fontWeight: '700', 
    color: '#9E9E9E', 
    letterSpacing: 0.3, 
    marginBottom: 10 
  },
  itemCard: { 
    backgroundColor: '#fff', 
    borderRadius: 14, 
    borderWidth: 1, 
    borderColor: '#eaf0f8', 
    padding: 12, 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginBottom: 8 
  },
  dateBlock: { 
    width: 42, 
    alignItems: 'center' 
  },
  dateMonth: { 
    fontSize: 9, 
    fontWeight: '700', 
    color: '#00a385', 
    letterSpacing: 0.3 
  },
  dateDay: { 
    fontSize: 20, 
    fontWeight: '800', 
    color: '#0d1f30', 
    lineHeight: 22 
  },
  divider: { 
    width: 1.5, 
    backgroundColor: '#eaf0f8', 
    alignSelf: 'stretch', 
    marginHorizontal: 4 
  },
  iconEmoji: { 
    fontSize: 16 
  },
  infoContainer: { 
    flex: 1 
  },
  itemName: { 
    fontSize: 13, 
    fontWeight: '600', 
    color: '#0d1f30' 
  },
  itemDate: { 
    fontSize: 11, 
    color: '#8a9fb4', 
    marginTop: 1 
  },
  badge: { 
    paddingHorizontal: 10, 
    paddingVertical: 4, 
    borderRadius: 12,
    minWidth: 74,
    alignItems: 'center'
  },
  badgeText: { 
    fontSize: 11, 
    fontWeight: '600' 
  },
  emptyContainer: { 
    padding: 20, 
    alignItems: 'center' 
  },
  emptyText: { 
    color: '#7a94aa', 
    fontSize: 13, 
    textAlign: 'center' 
  }
});