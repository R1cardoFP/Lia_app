import React, { createContext, ReactNode, useCallback, useContext, useState } from 'react';

export interface ItemReserva {
  id: number;
  nome?: string;
  name?: string;
  model?: string | null;
  description?: string | null;
  image?: string | null;
  is_kit: boolean;
  price_day?: number | string | null;
  quantidade?: number;
  quantidadeSelecionada: number;
  [key: string]: any;
}

export interface EstadoReserva {
  dataInicio: string;
  dataFim: string;
  motivo: string;
  curso: string;
  centroCusto: string | number;
  isCiclica: boolean;
  diaCiclico: number | null;
  itens: ItemReserva[];
}

interface ReservaContextType {
  reserva: EstadoReserva;
  iniciarReserva: (dadosIniciais: Partial<EstadoReserva>) => void;
  atualizarDadosReserva: (dados: Partial<EstadoReserva>) => void;
  adicionarItem: (item: any, quantidade: number) => void;
  alterarQuantidade: (itemId: number, isKit: boolean, novaQuantidade: number) => void;
  removerItem: (itemId: number, isKit: boolean) => void;
  limparReserva: () => void;
  temDatasSelecionadas: boolean;
  temReservaAtiva: boolean;
  totalItensCarrinho: number;
}

const ReservaContext = createContext<ReservaContextType | undefined>(undefined);

const estadoInicial: EstadoReserva = {
  dataInicio: '',
  dataFim: '',
  motivo: '',
  curso: '',
  centroCusto: '',
  isCiclica: false,
  diaCiclico: null,
  itens: [],
};

export function ReservaProvider({ children }: { children: ReactNode }) {
  const [reserva, setReserva] = useState<EstadoReserva>(estadoInicial);

  const atualizarDadosReserva = useCallback((dados: Partial<EstadoReserva>) => {
    setReserva((atual) => ({
      ...atual,
      ...dados,
    }));
  }, []);

  const iniciarReserva = useCallback((dadosIniciais: Partial<EstadoReserva>) => {
    setReserva((atual) => ({
      ...atual,
      ...dadosIniciais,
    }));
  }, []);

  const adicionarItem = useCallback((item: any, quantidade: number) => {
    const isKit = Boolean(item.is_kit);
    const idNum = Number(item.id);
    const qtdLimpa = Math.max(1, Number(quantidade) || 1);

    setReserva((reservaAtual) => {
      const idx = reservaAtual.itens.findIndex(
        (i) => Number(i.id) === idNum && Boolean(i.is_kit) === isKit
      );

      const novosItens = [...reservaAtual.itens];
      const maxStock = Number(item.quantidade ?? item.kit_unities_count ?? item.item_unities_count ?? qtdLimpa);

      if (idx > -1) {
        novosItens[idx] = {
          ...novosItens[idx],
          ...item,
          id: idNum,
          nome: item.nome || item.name || novosItens[idx].nome,
          is_kit: isKit,
          quantidade: maxStock > 0 ? maxStock : novosItens[idx].quantidade,
          quantidadeSelecionada: maxStock > 0 ? Math.min(qtdLimpa, maxStock) : qtdLimpa,
        };
      } else {
        novosItens.push({
          ...item,
          id: idNum,
          nome: item.nome || item.name || 'Equipamento',
          is_kit: isKit,
          quantidade: maxStock,
          quantidadeSelecionada: maxStock > 0 ? Math.min(qtdLimpa, maxStock) : qtdLimpa,
        });
      }

      return { ...reservaAtual, itens: novosItens };
    });
  }, []);

  const alterarQuantidade = useCallback((itemId: number, isKit: boolean, novaQuantidade: number) => {
    setReserva((reservaAtual) => {
      if (novaQuantidade <= 0) {
        return {
          ...reservaAtual,
          itens: reservaAtual.itens.filter(
            (i) => !(Number(i.id) === Number(itemId) && Boolean(i.is_kit) === Boolean(isKit))
          ),
        };
      }

      return {
        ...reservaAtual,
        itens: reservaAtual.itens.map((i) =>
          Number(i.id) === Number(itemId) && Boolean(i.is_kit) === Boolean(isKit)
            ? { ...i, quantidadeSelecionada: novaQuantidade }
            : i
        ),
      };
    });
  }, []);

  const removerItem = useCallback((itemId: number, isKit: boolean) => {
    setReserva((reservaAtual) => ({
      ...reservaAtual,
      itens: reservaAtual.itens.filter(
        (i) => !(Number(i.id) === Number(itemId) && Boolean(i.is_kit) === Boolean(isKit))
      ),
    }));
  }, []);

  const limparReserva = useCallback(() => {
    setReserva(estadoInicial);
  }, []);

  const temDatasSelecionadas = Boolean(reserva.dataInicio && reserva.dataFim);
  const temReservaAtiva = reserva.itens.length > 0 || temDatasSelecionadas;
  const totalItensCarrinho = reserva.itens.reduce(
    (soma, item) => soma + (Number(item.quantidadeSelecionada) || 1),
    0
  );

  return (
    <ReservaContext.Provider
      value={{
        reserva,
        iniciarReserva,
        atualizarDadosReserva,
        adicionarItem,
        alterarQuantidade,
        removerItem,
        limparReserva,
        temDatasSelecionadas,
        temReservaAtiva,
        totalItensCarrinho,
      }}
    >
      {children}
    </ReservaContext.Provider>
  );
}

export function useReserva() {
  const context = useContext(ReservaContext);
  if (!context) {
    throw new Error('useReserva deve ser usado dentro de um ReservaProvider');
  }
  return context;
}
