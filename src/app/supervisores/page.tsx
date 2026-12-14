"use client";

// Tela Supervisores (`/supervisores`): CRUD de supervisores (criar, renomear,
// trocar cor, excluir). Supervisor é só um nome + cor, sem cadastro/login.

import { useStore } from "@/components/Store";
import { CadastroNomeCor } from "@/components/CadastroNomeCor";

export default function SupervisoresPage() {
  const { supervisores, addSupervisor, updateSupervisor, removeSupervisor, mapa, carregado } = useStore();
  return (
    <CadastroNomeCor
      textos={{
        titulo: "Supervisores",
        descricao: "Cadastre os supervisores e defina suas cores para os relatórios.",
        novo: "Novo supervisor",
        placeholder: "Nome do supervisor…",
        vazioTitulo: "Nenhum supervisor ainda",
        vazioTexto: "Adicione o primeiro supervisor acima para começar.",
        confirmarRemocao: (nome) => `Remover "${nome}"? Os produtos atribuídos ficarão sem supervisor.`,
      }}
      itens={supervisores}
      mapa={mapa}
      carregado={carregado}
      onAdd={addSupervisor}
      onUpdate={updateSupervisor}
      onRemove={removeSupervisor}
    />
  );
}
