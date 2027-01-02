import { useAuth } from '@/hooks/useAuth';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Calendar, LocaleConfig } from 'react-native-calendars';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ItemReserva, useReserva } from '../../../contexts/reservaContext';
import api, { API_URL } from '../../../services/api';

LocaleConfig.locales['pt'] = {
  monthNames: [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ],
  monthNamesShort: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
  dayNames: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
  dayNamesShort: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
  today: 'Hoje',
};
LocaleConfig.defaultLocale = 'pt';

const DIAS_DA_SEMANA = [
  { id: 1, label: 'Segunda-feira' },
  { id: 2, label: 'Terça-feira' },
  { id: 3, label: 'Quarta-feira' },
  { id: 4, label: 'Quinta-feira' },
  { id: 5, label: 'Sexta-feira' },
  { id: 6, label: 'Sábado' },
  { id: 0, label: 'Domingo' },
];

interface CentroCusto {
  id: number;
  name: string;
}

interface OcupacaoArtigo {
  total: number;
  dias: Record<string, { ocupado: number; esgotado: boolean }>;
}

function chaveArtigo(item: { id: number; is_kit: boolean }): string {
  return `${item.is_kit ? 'kit' : 'item'}-${item.id}`;
}

function adicionarDiasIso(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function formatarData(iso: string): string {
  return iso ? iso.split('-').reverse().join('/') : '';
}

export default function FazerReserva() {
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const tabBarHeight = 65 + Math.max(insets.bottom, 0);

  const {
    reserva,
    atualizarDadosReserva,
    alterarQuantidade,
    removerItem,
    limparReserva,
  } = useReserva();

  const [centrosCustoDB, setCentrosCustoDB] = useState<CentroCusto[]>([]);
  const [modalDataInicio, setModalDataInicio] = useState(false);
  const [modalDataFim, setModalDataFim] = useState(false);
  const [modalCentroCusto, setModalCentroCusto] = useState(false);
  const [modalDiaCiclico, setModalDiaCiclico] = useState(false);

  const [ocupacaoPorArtigo, setOcupacaoPorArtigo] = useState<Record<string, OcupacaoArtigo>>({});
  const [stockNoPeriodo, setStockNoPeriodo] = useState<Record<string, number>>({});
  const [verificandoStock, setVerificandoStock] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const hoje = (() => {
    const data = new Date();
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const dia = String(data.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  })();

  const dataInicio = reserva.dataInicio;
  const dataFim = reserva.dataFim;
  const motivo = reserva.motivo;
  const isCiclica = reserva.isCiclica;
  const diaCiclico = reserva.diaCiclico;
  const centroCustoId = reserva.centroCusto;
  const itens = reserva.itens;

  const mostrarAlerta = (titulo: string, mensagem: string) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.alert(`${titulo}\n\n${mensagem}`);
      return;
    }
    Alert.alert(titulo, mensagem);
  };

  // Carrega os centros de custo e pré-seleciona "Sem Centro de Custo" (id=1) como na Web
  useEffect(() => {
    let active = true;
    api
      .get('/centros-custo')
      .then((response) => {
        if (active && response.data.status === 'success') {
          const lista: CentroCusto[] = response.data.data || [];
          setCentrosCustoDB(lista);
          if (!centroCustoId && lista.length > 0) {
            const padrao = lista.find((c) => Number(c.id) === 1) || lista[0];
            atualizarDadosReserva({ centroCusto: padrao.id });
          }
        }
      })
      .catch(() => {
        console.log('Erro ao buscar centros de custo à API.');
        if (active) setCentrosCustoDB([]);
      });

    return () => {
      active = false;
    };
  }, [centroCustoId, atualizarDadosReserva]);

  // Carrega o calendário de dias ocupados de cada equipamento/kit presente no carrinho
  const assinaturaItensIds = itens.map((i) => `${i.is_kit ? 'k' : 'i'}:${i.id}`).join(',');

  useEffect(() => {
    let active = true;

    if (itens.length === 0) {
      return () => {
        active = false;
      };
    }

    Promise.all(
      itens.map(async (artigo) => {
        const tipo = artigo.is_kit ? 'kit' : 'item';
        const chave = chaveArtigo(artigo);
        try {
          const resp = await api.get(`/item/${artigo.id}/datas-esgotadas?tipo=${tipo}`);
          if (resp.data?.status === 'success') {
            return [
              chave,
              {
                total: Number(resp.data.data.total ?? 0),
                dias: resp.data.data.dias || {},
              },
            ] as const;
          }
        } catch (err) {
          console.log('Erro ao carregar ocupação do artigo:', chave, err);
        }
        return [
          chave,
          {
            total: Number(artigo.quantidade ?? 0),
            dias: {},
          },
        ] as const;
      })
    ).then((pares) => {
      if (!active) return;
      const mapa: Record<string, OcupacaoArtigo> = {};
      for (const [k, v] of pares) {
        mapa[k] = v;
      }
      setOcupacaoPorArtigo(mapa);
    });

    return () => {
      active = false;
    };
  }, [assinaturaItensIds, itens]);

  // Verifica o stock real disponível na API para o período selecionado (inclui conflitos entre kits e itens)
  const assinaturaStock = `${assinaturaItensIds}|${dataInicio}|${dataFim}|${isCiclica ? diaCiclico : 'cont'}`;

  useEffect(() => {
    let active = true;

    if (itens.length === 0 || !dataInicio || !dataFim || dataInicio > dataFim) {
      return () => {
        active = false;
      };
    }

    if (isCiclica && diaCiclico === null) {
      return () => {
        active = false;
      };
    }

    const ciclicaIdApi = isCiclica && diaCiclico !== null ? Number(diaCiclico) + 2 : 1;

    Promise.resolve()
      .then(() => {
        if (active) setVerificandoStock(true);
        return Promise.all(
          itens.map(async (artigo) => {
            const tipo = artigo.is_kit ? 'kit' : 'item';
            const chave = chaveArtigo(artigo);
            try {
              const resp = await api.get(
                `/item/${artigo.id}?tipo=${tipo}&start_date=${dataInicio}&end_date=${dataFim}&ciclica_id=${ciclicaIdApi}`
              );
              if (resp.data?.status === 'success') {
                return [chave, Number(resp.data.data?.quantidade ?? 0)] as const;
              }
            } catch (err) {
              console.log('Erro ao validar stock do período:', chave, err);
            }
            return [chave, Number(artigo.quantidade ?? 0)] as const;
          })
        );
      })
      .then((pares) => {
        if (!active) return;
        const mapa: Record<string, number> = {};
        for (const [k, disp] of pares) {
          mapa[k] = disp;
        }
        setStockNoPeriodo(mapa);
      })
      .finally(() => {
        if (active) setVerificandoStock(false);
      });

    return () => {
      active = false;
    };
  }, [assinaturaStock, itens, dataInicio, dataFim, isCiclica, diaCiclico]);

  // Calcula os dias onde pelo menos 1 equipamento do carrinho não tem unidades suficientes
  const diasBloqueados = (() => {
    const bloqueados = new Set<string>();
    for (const artigo of itens) {
      const chave = chaveArtigo(artigo);
      const infoArtigo = ocupacaoPorArtigo[chave];
      if (!infoArtigo) continue;
      const qtdPedida = Number(artigo.quantidadeSelecionada || 1);

      Object.entries(infoArtigo.dias).forEach(([dataIso, infoDia]) => {
        const livresNoDia = Math.max(0, infoArtigo.total - Number(infoDia.ocupado || 0));
        if (infoDia.esgotado || livresNoDia < qtdPedida) {
          bloqueados.add(dataIso);
        }
      });
    }
    return bloqueados;
  })();

  // Verifica se algum equipamento no carrinho não tem stock para todos os dias/quantidades do período
  const temPeriodoValido = Boolean(dataInicio && dataFim && dataInicio <= dataFim);

  const ocorreramDatasNoCiclo = (() => {
    if (!temPeriodoValido) return true;
    if (!isCiclica || diaCiclico === null) return true;
    const fim = new Date(`${dataFim}T00:00:00Z`);
    for (let d = new Date(`${dataInicio}T00:00:00Z`); d <= fim; d.setUTCDate(d.getUTCDate() + 1)) {
      if (d.getUTCDay() === Number(diaCiclico)) return true;
    }
    return false;
  })();

  const conflitosStock: { item: ItemReserva; disponivel: number }[] = [];
  if (temPeriodoValido && (!isCiclica || diaCiclico !== null)) {
    for (const artigo of itens) {
      const chave = chaveArtigo(artigo);
      let disp = stockNoPeriodo[chave];

      // Verifica também localmente nos dias do período enquanto a chamada da API não terminou
      const infoOcup = ocupacaoPorArtigo[chave];
      if (infoOcup) {
        let minLocal = infoOcup.total;
        const fim = new Date(`${dataFim}T00:00:00Z`);
        for (let d = new Date(`${dataInicio}T00:00:00Z`); d <= fim; d.setUTCDate(d.getUTCDate() + 1)) {
          if (isCiclica && diaCiclico !== null && d.getUTCDay() !== Number(diaCiclico)) continue;
          const iso = d.toISOString().slice(0, 10);
          const ocupadoDia = infoOcup.dias[iso]?.ocupado ?? 0;
          minLocal = Math.min(minLocal, Math.max(0, infoOcup.total - ocupadoDia));
        }
        disp = disp !== undefined ? Math.min(disp, minLocal) : minLocal;
      }

      if (disp !== undefined && disp < Number(artigo.quantidadeSelecionada || 1)) {
        conflitosStock.push({ item: artigo, disponivel: Math.max(0, disp) });
      }
    }
  }

  // Numa reserva contínua, impede selecionar Data de Fim para lá do primeiro dia ocupado após Data de Início
  const dataMinimaFim = dataInicio && dataInicio > hoje ? dataInicio : hoje;
  const dataMaximaFimContinua = (() => {
    if (!dataInicio || isCiclica) return undefined;
    const bloqueadosOrdenados = Array.from(diasBloqueados)
      .filter((d) => d >= dataInicio)
      .sort();
    if (bloqueadosOrdenados.length === 0) return undefined;
    const primeiroBloqueado = bloqueadosOrdenados[0];
    if (primeiroBloqueado <= dataInicio) return dataInicio;
    return adicionarDiasIso(primeiroBloqueado, -1);
  })();

  const construirMarcacoesCalendario = (selecionada: string) => {
    const marcacoes: Record<string, any> = {};

    if (temPeriodoValido) {
      const fim = new Date(`${dataFim}T00:00:00Z`);
      for (let d = new Date(`${dataInicio}T00:00:00Z`); d <= fim; d.setUTCDate(d.getUTCDate() + 1)) {
        if (isCiclica && diaCiclico !== null && d.getUTCDay() !== Number(diaCiclico)) continue;
        const iso = d.toISOString().slice(0, 10);
        marcacoes[iso] = {
          customStyles: {
            container: { backgroundColor: '#E0F2F1', borderRadius: 6 },
            text: { color: '#00695C', fontWeight: '700' },
          },
        };
      }
    }

    diasBloqueados.forEach((iso) => {
      marcacoes[iso] = {
        disabled: true,
        disableTouchEvent: true,
        customStyles: {
          container: { backgroundColor: '#FFEBEE', borderRadius: 6 },
          text: { color: '#C62828', fontWeight: '700', textDecorationLine: 'line-through' },
        },
      };
    });

    if (selecionada && !diasBloqueados.has(selecionada)) {
      marcacoes[selecionada] = {
        customStyles: {
          container: { backgroundColor: '#065294', borderRadius: 6 },
          text: { color: '#FFFFFF', fontWeight: '700' },
        },
      };
    }

    return marcacoes;
  };

  const aoEscolherDataInicio = (iso: string) => {
    if (diasBloqueados.has(iso)) {
      mostrarAlerta('Data ocupada', 'Pelo menos um equipamento do teu carrinho já está ocupado neste dia.');
      return;
    }

    let novaDataFim = dataFim;
    if (!novaDataFim || novaDataFim < iso) {
      novaDataFim = iso;
    } else if (!isCiclica) {
      // Se existir um dia ocupado entre a nova data de início e a data de fim anterior, ajusta para o próprio dia de início
      const temBloqueioNoMeio = Array.from(diasBloqueados).some((d) => d >= iso && d <= novaDataFim);
      if (temBloqueioNoMeio) {
        novaDataFim = iso;
      }
    }

    atualizarDadosReserva({ dataInicio: iso, dataFim: novaDataFim });
    setModalDataInicio(false);
  };

  const aoEscolherDataFim = (iso: string) => {
    if (diasBloqueados.has(iso)) {
      mostrarAlerta('Data ocupada', 'Pelo menos um equipamento do teu carrinho já está ocupado neste dia.');
      return;
    }

    if (dataInicio && !isCiclica) {
      const temBloqueioNoIntervalo = Array.from(diasBloqueados).some((d) => d >= dataInicio && d <= iso);
      if (temBloqueioNoIntervalo) {
        mostrarAlerta(
          'Período indisponível',
          'Existe pelo menos um dia ocupado dentro desse intervalo para os equipamentos do teu carrinho.'
        );
        return;
      }
    }

    if (dataInicio && isCiclica && diaCiclico !== null) {
      const fim = new Date(`${iso}T00:00:00Z`);
      for (let d = new Date(`${dataInicio}T00:00:00Z`); d <= fim; d.setUTCDate(d.getUTCDate() + 1)) {
        const dIso = d.toISOString().slice(0, 10);
        if (d.getUTCDay() === Number(diaCiclico) && diasBloqueados.has(dIso)) {
          mostrarAlerta(
            'Dia ocupado na repetição',
            `O dia ${formatarData(dIso)} já está ocupado para os equipamentos do teu carrinho.`
          );
          return;
        }
      }
    }

    atualizarDadosReserva({
      dataInicio: dataInicio || iso,
      dataFim: iso,
    });
    setModalDataFim(false);
  };

  const handleEsvaziarCarrinho = () => {
    const msg = 'Queres remover todos os equipamentos e limpar os dados do carrinho?';
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(msg)) {
        limparReserva();
      }
      return;
    }

    Alert.alert('Esvaziar Carrinho', msg, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sim, Esvaziar', style: 'destructive', onPress: () => limparReserva() },
    ]);
  };

  const calcularNumeroDias = () => {
    if (!temPeriodoValido) return 0;
    if (!isCiclica || diaCiclico === null) {
      const start = new Date(`${dataInicio}T00:00:00Z`);
      const end = new Date(`${dataFim}T00:00:00Z`);
      return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
    }

    let count = 0;
    const end = new Date(`${dataFim}T00:00:00Z`);
    for (let d = new Date(`${dataInicio}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      if (d.getUTCDay() === Number(diaCiclico)) count++;
    }
    return count;
  };

  const somaPorDia = (() => {
    let soma = 0;
    for (const i of itens) {
      if (
        i.price_day === null ||
        i.price_day === undefined ||
        i.price_day === 'Não definido' ||
        isNaN(Number(i.price_day))
      ) {
        return null;
      }
      soma += Number(i.price_day) * Number(i.quantidadeSelecionada || 1);
    }
    return soma;
  })();

  const numeroDias = calcularNumeroDias();
  const totalEstimado = somaPorDia !== null ? somaPorDia * Math.max(1, numeroDias) : 0;

  // Validação de perfil completo alinhada com a API / LIA_WEB
  const perfilCompleto = (() => {
    if (!user) return false;
    if (Number(user.user_type_id) === 6) return false;
    if (!/^[0-9]{9}$/.test(String(user.phone ?? '').trim())) return false;
    const tipoStr = String(user.tipo_user ?? '').trim();
    const temCurso = Boolean(user.curso && String(user.curso).trim() !== '');
    const temNumero = Boolean(user.n_aluno && String(user.n_aluno).trim() !== '');
    const tipoValido = ['1', '2', '3', '4'].includes(tipoStr);
    if (!tipoValido && !(tipoStr === '' && temCurso && temNumero)) return false;
    if (tipoStr === '1' && (!temCurso || !temNumero)) return false;
    return true;
  })();

  const centroCustoSelecionado = centrosCustoDB.find((c) => Number(c.id) === Number(centroCustoId)) || null;
  const diaCiclicoObj = DIAS_DA_SEMANA.find((d) => d.id === diaCiclico) || null;

  const confirmarSubmissao = () => {
    if (Platform.OS === 'web') {
      return Promise.resolve(
        typeof window !== 'undefined' && window.confirm('Tens a certeza que queres confirmar esta reserva?')
      );
    }

    return new Promise<boolean>((resolve) => {
      Alert.alert(
        'Confirmar Reserva',
        'Tens a certeza que queres confirmar esta reserva?',
        [
          { text: 'Voltar', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Sim, Confirmar', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) }
      );
    });
  };

  const handleConfirmarReservaFinal = async () => {
    if (itens.length === 0) {
      mostrarAlerta('Carrinho Vazio', 'Adiciona pelo menos um equipamento ou kit a partir do catálogo.');
      return;
    }

    if (!perfilCompleto) {
      mostrarAlerta('Perfil incompleto', 'Completa o teu perfil (tipo de utilizador, telemóvel e curso/número) antes de confirmar a reserva.');
      return;
    }

    if (!dataInicio || !dataFim) {
      mostrarAlerta('Faltam as datas', 'Escolhe a data de início e a data de fim da reserva.');
      return;
    }

    if (isCiclica && diaCiclico === null) {
      mostrarAlerta('Repetição semanal', 'Escolhe o dia da semana para a reserva cíclica.');
      return;
    }

    if (!ocorreramDatasNoCiclo) {
      mostrarAlerta(
        'Período inválido',
        `O dia escolhido (${diaCiclicoObj?.label || ''}) não ocorre entre ${formatarData(dataInicio)} e ${formatarData(dataFim)}.`
      );
      return;
    }

    if (conflitosStock.length > 0) {
      mostrarAlerta(
        'Equipamento ocupado',
        'Há equipamento no carrinho sem disponibilidade para as datas escolhidas. Altera as datas ou ajusta o carrinho.'
      );
      return;
    }

    if (!centroCustoSelecionado) {
      mostrarAlerta('Centro de Custo', 'Seleciona um centro de custo válido.');
      return;
    }

    if (!motivo.trim()) {
      mostrarAlerta('Motivo obrigatório', 'Indica o motivo da requisição.');
      return;
    }

    if (somaPorDia === null) {
      mostrarAlerta('Preço indisponível', 'Um dos equipamentos no carrinho não tem preço diário definido.');
      return;
    }

    if (!(await confirmarSubmissao())) return;

    setSubmitting(true);
    try {
      const itensPuros = itens
        .filter((i) => !i.is_kit)
        .map((i) => ({ id: i.id, quantity: i.quantidadeSelecionada }));

      const kitsPuros = itens
        .filter((i) => i.is_kit)
        .map((i) => ({ id: i.id, quantity: i.quantidadeSelecionada }));

      const ciclicaFormatada = isCiclica && diaCiclico !== null ? Number(diaCiclico) + 2 : 1;

      const response = await api.post('/reservas/criar', {
        description: motivo.trim(),
        start_date: dataInicio,
        end_date: dataFim,
        cost_center_id: centroCustoSelecionado.id,
        ciclica_id: ciclicaFormatada,
        items: itensPuros,
        kits: kitsPuros,
      });

      if (response.data?.status !== 'success') {
        throw new Error(response.data?.message || 'O servidor não confirmou a criação da reserva.');
      }

      limparReserva();
      if (Platform.OS === 'web') {
        mostrarAlerta('Sucesso', 'A tua reserva foi submetida com sucesso!');
        router.push('/reservas');
      } else {
        Alert.alert('Sucesso', 'A tua reserva foi submetida com sucesso!', [
          { text: 'OK', onPress: () => router.push('/reservas') },
        ]);
      }
    } catch (error: any) {
      const res = error?.response;
      let mensagemErro =
        res?.data?.message || error.message || 'Ocorreu um problema ao submeter a reserva no servidor.';
      if (res?.data?.errors && typeof res.data.errors === 'object') {
        const primeira = (Object.values(res.data.errors).flat().filter(Boolean) as string[])[0];
        if (primeira) mensagemErro = primeira;
      }
      mostrarAlerta('Erro ao Reservar', mensagemErro);
    } finally {
      setSubmitting(false);
    }
  };

  const obterUrlImagem = (caminho?: string | null): string | undefined => {
    if (!caminho) return undefined;
    return `${API_URL}/${caminho.startsWith('/') ? caminho.substring(1) : caminho}`;
  };

  const temConflitoOuInvalido =
    conflitosStock.length > 0 ||
    !temPeriodoValido ||
    !ocorreramDatasNoCiclo ||
    (isCiclica && diaCiclico === null) ||
    somaPorDia === null ||
    !perfilCompleto;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* CABEÇALHO DO CARRINHO */}
      <View style={styles.headerCarrinho}>
        <View style={{ flex: 1, marginRight: 10 }}>
          <Text style={styles.tituloPrincipal}>Carrinho de Reserva</Text>
          <Text style={styles.subtituloPrincipal}>
            {itens.length === 0
              ? 'Adiciona equipamentos no catálogo e escolhe as datas'
              : `${itens.length} ${itens.length === 1 ? 'equipamento no carrinho' : 'equipamentos no carrinho'}`}
          </Text>
        </View>
        {(itens.length > 0 || dataInicio || dataFim || motivo) && (
          <TouchableOpacity style={styles.btnLimparTudo} onPress={handleEsvaziarCarrinho}>
            <Text style={styles.btnLimparTudoText}>Esvaziar</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.corpoFormulario}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: itens.length > 0 ? tabBarHeight + 135 : tabBarHeight + 35,
          }}
        >
          {/* 1. EQUIPAMENTOS NO CARRINHO */}
          {itens.length === 0 ? (
            <View style={styles.carrinhoVazioCard}>
              <View style={styles.carrinhoVazioIcone}>
                <Ionicons name="cart-outline" size={34} color="#065294" />
              </View>
              <Text style={styles.carrinhoVazioTitulo}>O teu carrinho está vazio</Text>
              <Text style={styles.carrinhoVazioTexto}>
                Escolhe os equipamentos ou kits no catálogo, adiciona ao carrinho e volta aqui para selecionar as datas.
              </Text>
              <TouchableOpacity style={styles.btnIrAoCatalogo} onPress={() => router.push('/catalogo')}>
                <Ionicons name="grid-outline" size={17} color="#FFF" style={{ marginRight: 6 }} />
                <Text style={styles.btnIrAoCatalogoText}>Ver Catálogo</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ marginBottom: 10 }}>
              <View style={styles.seccaoHeaderRow}>
                <Text style={styles.sectionTitle}>EQUIPAMENTOS NO CARRINHO</Text>
                <TouchableOpacity onPress={() => router.push('/catalogo')}>
                  <Text style={styles.linkAdicionarMais}>+ Adicionar mais</Text>
                </TouchableOpacity>
              </View>

              {itens.map((item, index) => {
                const chave = chaveArtigo(item);
                const totalFisico = ocupacaoPorArtigo[chave]?.total ?? Number(item.quantidade || 99);
                const maxPermitido =
                  temPeriodoValido && stockNoPeriodo[chave] !== undefined
                    ? Math.max(1, stockNoPeriodo[chave])
                    : Math.max(1, totalFisico);
                const conflitoItem = conflitosStock.find(
                  (c) => c.item.id === item.id && c.item.is_kit === item.is_kit
                );

                return (
                  <View
                    key={`${chave}-${index}`}
                    style={[styles.cardLista, conflitoItem && styles.cardListaConflito]}
                  >
                    <TouchableOpacity
                      style={styles.cardContentInternal}
                      activeOpacity={0.8}
                      onPress={() => router.push(`/detalhes/${item.id}?tipo=${item.is_kit ? 'kit' : 'item'}`)}
                    >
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
                        <Text style={styles.cardSubtitulo} numberOfLines={1}>
                          {item.is_kit ? 'Kit completo' : item.model || item.description || 'Equipamento'}
                        </Text>
                        <Text style={styles.textoPreco}>{Number(item.price_day || 0).toFixed(2)}€ / dia</Text>

                        {conflitoItem && (
                          <View style={styles.badgeConflitoItem}>
                            <Ionicons name="alert-circle" size={13} color="#C62828" />
                            <Text style={styles.badgeConflitoTexto}>
                              {conflitoItem.disponivel <= 0
                                ? 'Ocupado nestas datas'
                                : `Só ${conflitoItem.disponivel} disp. nestas datas`}
                            </Text>
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>

                    <View style={styles.controlosItemDireita}>
                      <View style={styles.stepperMini}>
                        <TouchableOpacity
                          style={styles.stepperMiniBtn}
                          onPress={() =>
                            alterarQuantidade(item.id, item.is_kit, Number(item.quantidadeSelecionada) - 1)
                          }
                        >
                          <Ionicons name="remove" size={15} color="#065294" />
                        </TouchableOpacity>
                        <Text style={styles.stepperMiniValor}>{item.quantidadeSelecionada}</Text>
                        <TouchableOpacity
                          style={[
                            styles.stepperMiniBtn,
                            Number(item.quantidadeSelecionada) >= maxPermitido && { opacity: 0.35 },
                          ]}
                          disabled={Number(item.quantidadeSelecionada) >= maxPermitido}
                          onPress={() =>
                            alterarQuantidade(
                              item.id,
                              item.is_kit,
                              Math.min(maxPermitido, Number(item.quantidadeSelecionada) + 1)
                            )
                          }
                        >
                          <Ionicons name="add" size={15} color="#065294" />
                        </TouchableOpacity>
                      </View>

                      <TouchableOpacity
                        style={styles.btnRemoverItem}
                        onPress={() => removerItem(item.id, item.is_kit)}
                      >
                        <Ionicons name="trash-outline" size={19} color="#C62828" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* AVISO DE PERFIL INCOMPLETO */}
          {!perfilCompleto && (
            <TouchableOpacity
              style={styles.avisoPerfilCard}
              onPress={() => router.push('/editar-perfil')}
              activeOpacity={0.85}
            >
              <Ionicons name="person-circle-outline" size={22} color="#B45309" style={{ marginRight: 10 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.avisoPerfilTitulo}>Completa o teu perfil para reservar</Text>
                <Text style={styles.avisoPerfilTexto}>
                  Indica o tipo de utilizador, telemóvel e curso/número em Editar Perfil.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#B45309" />
            </TouchableOpacity>
          )}

          {/* AVISO DE CONFLITO DE DATAS / EQUIPAMENTO OCUPADO */}
          {conflitosStock.length > 0 && (
            <View style={styles.alertaOcupadoCard}>
              <Ionicons name="ban-outline" size={21} color="#C62828" style={{ marginRight: 10 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.alertaOcupadoTitulo}>Indisponível nas datas escolhidas</Text>
                <Text style={styles.alertaOcupadoTexto}>
                  {conflitosStock.map((c) => c.item.nome || c.item.name).join(', ')} já está ocupado neste período.
                  Escolhe outras datas, reduz a quantidade ou remove-o do carrinho.
                </Text>
              </View>
            </View>
          )}

          {/* 2. DADOS E DATAS DA RESERVA */}
          <View style={styles.dadosCard}>
            <Text style={styles.dadosTitulo}>Datas e Dados da Reserva</Text>
            {itens.length === 0 && (
              <Text style={styles.dadosAjuda}>
                Se já sabes as datas, podes guardá-las aqui para o catálogo mostrar a disponibilidade nesses dias.
              </Text>
            )}

            {/* DATAS LADO A LADO */}
            <View style={styles.gridRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Data de Início</Text>
                <TouchableOpacity style={styles.inputWrapper} onPress={() => setModalDataInicio(true)}>
                  <Ionicons name="calendar-outline" size={15} color="#7a94aa" style={styles.inputIcon} />
                  <View style={styles.inpFake}>
                    <Text style={dataInicio ? styles.dropdownText : styles.dropdownPlaceholder}>
                      {dataInicio ? formatarData(dataInicio) : 'Escolher...'}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Data de Fim</Text>
                <TouchableOpacity style={styles.inputWrapper} onPress={() => setModalDataFim(true)}>
                  <Ionicons name="calendar-outline" size={15} color="#7a94aa" style={styles.inputIcon} />
                  <View style={styles.inpFake}>
                    <Text style={dataFim ? styles.dropdownText : styles.dropdownPlaceholder}>
                      {dataFim ? formatarData(dataFim) : 'Escolher...'}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {diasBloqueados.size > 0 && (
              <Text style={styles.notaDiasBloqueados}>
                Os dias já ocupados para os equipamentos do carrinho aparecem bloqueados a vermelho no calendário.
              </Text>
            )}

            {/* REPETIÇÃO SEMANAL (CÍCLICA) */}
            <View style={styles.rowSwitch}>
              <View style={{ flex: 1 }}>
                <Text style={styles.labelSwitch}>Reserva Cíclica</Text>
                <Text style={styles.sublabelSwitch}>Repetir num dia da semana específico?</Text>
              </View>
              <Switch
                value={isCiclica}
                onValueChange={(val) =>
                  atualizarDadosReserva({
                    isCiclica: val,
                    diaCiclico: val ? diaCiclico : null,
                  })
                }
                trackColor={{ false: '#B0BEC5', true: '#00a385' }}
                thumbColor="#fff"
                ios_backgroundColor="#B0BEC5"
              />
            </View>

            {isCiclica && (
              <View>
                <Text style={styles.label}>Dia da Semana</Text>
                <TouchableOpacity style={styles.inputWrapper} onPress={() => setModalDiaCiclico(true)}>
                  <Ionicons name="repeat-outline" size={15} color="#7a94aa" style={styles.inputIcon} />
                  <View style={styles.inpFake}>
                    <Text style={diaCiclicoObj ? styles.dropdownText : styles.dropdownPlaceholder}>
                      {diaCiclicoObj ? `Todas as ${diaCiclicoObj.label}s` : 'Selecionar dia...'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-down" size={15} color="#7a94aa" style={styles.inputIconRight} />
                </TouchableOpacity>

                {temPeriodoValido && diaCiclicoObj && !ocorreramDatasNoCiclo && (
                  <Text style={styles.textoErroInline}>
                    {diaCiclicoObj.label} não ocorre entre {formatarData(dataInicio)} e {formatarData(dataFim)}.
                  </Text>
                )}
              </View>
            )}

            {itens.length > 0 && (
              <>
                {/* CENTRO DE CUSTO */}
                <View>
                  <Text style={styles.label}>Centro de Custo</Text>
                  <TouchableOpacity style={styles.inputWrapper} onPress={() => setModalCentroCusto(true)}>
                    <Ionicons name="business-outline" size={15} color="#7a94aa" style={styles.inputIcon} />
                    <View style={styles.inpFake}>
                      <Text style={centroCustoSelecionado ? styles.dropdownText : styles.dropdownPlaceholder}>
                        {centroCustoSelecionado ? centroCustoSelecionado.name : 'Selecionar centro de custo...'}
                      </Text>
                    </View>
                    <Ionicons name="chevron-down" size={15} color="#7a94aa" style={styles.inputIconRight} />
                  </TouchableOpacity>
                </View>

                {/* MOTIVO */}
                <View>
                  <Text style={styles.label}>Motivo / Justificação</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons
                      name="document-text-outline"
                      size={15}
                      color="#7a94aa"
                      style={[styles.inputIcon, { top: 14 }]}
                    />
                    <TextInput
                      style={[styles.inp, { height: 86, textAlignVertical: 'top', paddingTop: 12 }]}
                      multiline
                      maxLength={191}
                      placeholder="Ex.: Projeto da UC de Produção Audiovisual"
                      placeholderTextColor="#9bb0c4"
                      value={motivo}
                      onChangeText={(texto) => atualizarDadosReserva({ motivo: texto })}
                    />
                  </View>
                </View>

                {centroCustoSelecionado && Number(centroCustoSelecionado.id) !== 1 && (
                  <View style={styles.avisoIpvcContainer}>
                    <Ionicons
                      name="information-circle-outline"
                      size={19}
                      color="#00695C"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.avisoIpvcTexto}>
                      O valor estimado é imputado ao centro de custo selecionado, sem custo para ti.
                    </Text>
                  </View>
                )}
              </>
            )}
          </View>
        </ScrollView>
      </View>

      {/* BARRA INFERIOR DE RESUMO E CONFIRMAÇÃO */}
      {itens.length > 0 && (
        <View style={[styles.bottomBar, { paddingBottom: tabBarHeight + 12 }]}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.totalLabel}>Total estimado</Text>
            <Text style={styles.totalValor}>
              {temPeriodoValido ? `${totalEstimado.toFixed(2)} €` : `${(somaPorDia ?? 0).toFixed(2)} € / dia`}
            </Text>
            <Text style={[styles.totalSub, conflitosStock.length > 0 && { color: '#C62828', fontWeight: '700' }]}>
              {verificandoStock
                ? 'A verificar disponibilidade...'
                : conflitosStock.length > 0
                ? 'Ocupado nas datas escolhidas'
                : temPeriodoValido
                ? `${numeroDias} ${numeroDias === 1 ? 'dia' : 'dias'} · ${(somaPorDia ?? 0).toFixed(2)}€/dia`
                : 'Escolhe as datas acima'}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.btnConfirmar,
              (submitting || verificandoStock || temConflitoOuInvalido) && styles.btnConfirmarDesativado,
            ]}
            onPress={handleConfirmarReservaFinal}
            disabled={submitting || verificandoStock || temConflitoOuInvalido}
          >
            {submitting ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <>
                <Ionicons
                  name={conflitosStock.length > 0 ? 'ban-outline' : 'checkmark-circle-outline'}
                  size={19}
                  color="#FFF"
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.btnConfirmarText}>
                  {conflitosStock.length > 0 ? 'Indisponível' : 'Confirmar'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* MODAL DATA DE INÍCIO */}
      <Modal
        visible={modalDataInicio}
        transparent
        animationType="fade"
        onRequestClose={() => setModalDataInicio(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Data de Início</Text>
            <Calendar
              markingType="custom"
              markedDates={construirMarcacoesCalendario(dataInicio)}
              minDate={hoje}
              disableAllTouchEventsForDisabledDays
              theme={{
                calendarBackground: '#ffffff',
                dayTextColor: '#212121',
                monthTextColor: '#0d1f30',
                textDisabledColor: '#B0BEC5',
                todayTextColor: '#065294',
                arrowColor: '#065294',
              }}
              onDayPress={(day) => aoEscolherDataInicio(day.dateString)}
            />
            {diasBloqueados.size > 0 && (
              <View style={styles.legendaModalRow}>
                <View style={styles.legendaModalDot} />
                <Text style={styles.legendaModalTexto}>Ocupado (indisponível para selecionar)</Text>
              </View>
            )}
            <TouchableOpacity style={styles.modalCancelar} onPress={() => setModalDataInicio(false)}>
              <Text style={styles.modalCancelarText}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL DATA DE FIM */}
      <Modal
        visible={modalDataFim}
        transparent
        animationType="fade"
        onRequestClose={() => setModalDataFim(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Data de Fim</Text>
            <Calendar
              markingType="custom"
              markedDates={construirMarcacoesCalendario(dataFim)}
              minDate={dataMinimaFim}
              maxDate={dataMaximaFimContinua}
              disableAllTouchEventsForDisabledDays
              theme={{
                calendarBackground: '#ffffff',
                dayTextColor: '#212121',
                monthTextColor: '#0d1f30',
                textDisabledColor: '#B0BEC5',
                todayTextColor: '#065294',
                arrowColor: '#065294',
              }}
              onDayPress={(day) => aoEscolherDataFim(day.dateString)}
            />
            {diasBloqueados.size > 0 && (
              <View style={styles.legendaModalRow}>
                <View style={styles.legendaModalDot} />
                <Text style={styles.legendaModalTexto}>Ocupado (indisponível para selecionar)</Text>
              </View>
            )}
            <TouchableOpacity style={styles.modalCancelar} onPress={() => setModalDataFim(false)}>
              <Text style={styles.modalCancelarText}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL CENTRO DE CUSTO */}
      <Modal
        visible={modalCentroCusto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalCentroCusto(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Centro de Custo</Text>
            <ScrollView>
              {centrosCustoDB.map((cc) => (
                <TouchableOpacity
                  key={cc.id}
                  style={styles.modalOpcao}
                  onPress={() => {
                    atualizarDadosReserva({ centroCusto: cc.id });
                    setModalCentroCusto(false);
                  }}
                >
                  <Text
                    style={[
                      styles.modalOpcaoText,
                      Number(centroCustoId) === Number(cc.id) && styles.modalOpcaoAtiva,
                    ]}
                  >
                    {cc.name}
                  </Text>
                  {Number(centroCustoId) === Number(cc.id) && (
                    <Ionicons name="checkmark-circle" size={20} color="#00a385" />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.modalCancelar} onPress={() => setModalCentroCusto(false)}>
              <Text style={styles.modalCancelarText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL DIA DA SEMANA (CÍCLICA) */}
      <Modal
        visible={modalDiaCiclico}
        transparent
        animationType="fade"
        onRequestClose={() => setModalDiaCiclico(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Dia da Semana</Text>
            {DIAS_DA_SEMANA.map((dia) => (
              <TouchableOpacity
                key={dia.id}
                style={styles.modalOpcao}
                onPress={() => {
                  atualizarDadosReserva({ diaCiclico: dia.id });
                  setModalDiaCiclico(false);
                }}
              >
                <Text style={[styles.modalOpcaoText, diaCiclico === dia.id && styles.modalOpcaoAtiva]}>
                  {dia.label}
                </Text>
                {diaCiclico === dia.id && <Ionicons name="checkmark-circle" size={20} color="#00a385" />}
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.modalCancelar} onPress={() => setModalDiaCiclico(false)}>
              <Text style={styles.modalCancelarText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#ffffff' },
  headerCarrinho: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 13,
    backgroundColor: '#FFF',
  },
  tituloPrincipal: { fontSize: 22, fontWeight: '800', color: '#0d1f30', marginBottom: 2 },
  subtituloPrincipal: { fontSize: 12, color: '#5a7590', marginTop: 2 },
  btnLimparTudo: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#FFEBEE',
    borderWidth: 1,
    borderColor: '#ffcdd2',
  },
  btnLimparTudoText: { color: '#C62828', fontWeight: 'bold', fontSize: 13 },

  corpoFormulario: { flex: 1, backgroundColor: '#f4f7fc' },

  seccaoHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 12, fontWeight: '800', color: '#7a94aa', letterSpacing: 0.5 },
  linkAdicionarMais: { fontSize: 13, fontWeight: '700', color: '#00a385' },

  carrinhoVazioCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  carrinhoVazioIcone: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EAF2FA',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  carrinhoVazioTitulo: { fontSize: 17, fontWeight: '800', color: '#0d1f30', marginBottom: 6 },
  carrinhoVazioTexto: {
    fontSize: 13.5,
    color: '#5a7590',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 16,
  },
  btnIrAoCatalogo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#00a385',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  btnIrAoCatalogoText: { color: '#FFF', fontWeight: '700', fontSize: 14 },

  cardLista: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    marginBottom: 10,
    borderRadius: 16,
    paddingRight: 12,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardListaConflito: {
    borderColor: '#EF9A9A',
    backgroundColor: '#FFFBFB',
  },
  cardContentInternal: { flexDirection: 'row', alignItems: 'center', padding: 12, flex: 1 },
  imagemListaMock: { width: 58, height: 58, backgroundColor: '#E8EAF6', borderRadius: 12, marginRight: 12 },
  listaTextoInfo: { flex: 1, justifyContent: 'center' },
  cardTitulo: { fontSize: 14.5, fontWeight: 'bold', color: '#0d1f30', marginBottom: 2 },
  cardSubtitulo: { fontSize: 12, color: '#757575', marginBottom: 3 },
  textoPreco: { fontSize: 12, fontWeight: '700', color: '#065294' },

  badgeConflitoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: '#FFEBEE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 5,
  },
  badgeConflitoTexto: { fontSize: 11, fontWeight: '700', color: '#C62828' },

  controlosItemDireita: { alignItems: 'flex-end', gap: 8 },
  stepperMini: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 2,
  },
  stepperMiniBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperMiniValor: { fontSize: 13.5, fontWeight: '700', color: '#0d1f30', paddingHorizontal: 9 },
  btnRemoverItem: { padding: 4 },

  avisoPerfilCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#FFE082',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  avisoPerfilTitulo: { fontSize: 13.5, fontWeight: '800', color: '#92400E' },
  avisoPerfilTexto: { fontSize: 12, color: '#B45309', marginTop: 2, lineHeight: 16 },

  alertaOcupadoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    borderWidth: 1,
    borderColor: '#FFCDD2',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  alertaOcupadoTitulo: { fontSize: 13.5, fontWeight: '800', color: '#C62828' },
  alertaOcupadoTexto: { fontSize: 12.5, color: '#B71C1C', marginTop: 2, lineHeight: 17 },

  dadosCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  dadosTitulo: { fontSize: 16, fontWeight: '800', color: '#0d1f30' },
  dadosAjuda: { fontSize: 12.5, color: '#5a7590', lineHeight: 18 },
  notaDiasBloqueados: { fontSize: 11.5, color: '#5a7590', lineHeight: 16, marginTop: -4 },
  textoErroInline: { fontSize: 12, color: '#C62828', fontWeight: '600', marginTop: 2 },

  gridRow: { flexDirection: 'row', gap: 10 },
  label: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#5a7590',
    marginBottom: 5,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  inputWrapper: { position: 'relative', justifyContent: 'center' },
  inputIcon: { position: 'absolute', left: 12, zIndex: 1 },
  inputIconRight: { position: 'absolute', right: 12, zIndex: 1 },
  inp: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3ec',
    borderRadius: 8,
    paddingLeft: 36,
    paddingRight: 12,
    fontSize: 14,
    paddingVertical: 11,
    color: '#0d1f30',
  },
  inpFake: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3ec',
    borderRadius: 8,
    paddingLeft: 36,
    paddingRight: 28,
    justifyContent: 'center',
    height: 44,
  },
  dropdownText: { fontSize: 13.5, color: '#0d1f30', fontWeight: '600' },
  dropdownPlaceholder: { fontSize: 13.5, color: '#9bb0c4' },

  rowSwitch: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#EEF2F6',
    padding: 12,
    borderRadius: 12,
  },
  labelSwitch: { fontSize: 14, fontWeight: '700', color: '#0d1f30' },
  sublabelSwitch: { fontSize: 12, color: '#5a7590', marginTop: 2, paddingRight: 10 },

  avisoIpvcContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,163,133,0.12)',
    padding: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  avisoIpvcTexto: { color: '#00695C', fontSize: 12.5, fontWeight: '600', flex: 1, lineHeight: 17 },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: '#eef2f7',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 12,
  },
  totalLabel: { fontSize: 11, color: '#5a7590', fontWeight: '600' },
  totalValor: { fontSize: 21, fontWeight: '800', color: '#065294', marginTop: 1 },
  totalSub: { fontSize: 11.5, color: '#7a94aa', marginTop: 1 },
  btnConfirmar: {
    backgroundColor: '#00a385',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    height: 48,
    borderRadius: 12,
  },
  btnConfirmarDesativado: {
    backgroundColor: '#90A4AE',
  },
  btnConfirmarText: { color: '#fff', fontSize: 14.5, fontWeight: '700' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 31, 48, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 360,
    elevation: 5,
    maxHeight: '82%',
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0d1f30', marginBottom: 12, textAlign: 'center' },
  modalOpcao: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
    alignItems: 'center',
  },
  modalOpcaoText: { fontSize: 15, color: '#334e68', flex: 1 },
  modalOpcaoAtiva: { color: '#00a385', fontWeight: '700' },
  legendaModalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  legendaModalDot: {
    width: 12,
    height: 12,
    borderRadius: 4,
    backgroundColor: '#FFEBEE',
    borderWidth: 1,
    borderColor: '#C62828',
    marginRight: 6,
  },
  legendaModalTexto: { fontSize: 12, color: '#5a7590', fontWeight: '600' },
  modalCancelar: {
    marginTop: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#FFEBEE',
    alignItems: 'center',
  },
  modalCancelarText: { fontSize: 14, fontWeight: '700', color: '#C62828' },
});
