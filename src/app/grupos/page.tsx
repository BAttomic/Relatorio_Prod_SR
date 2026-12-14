"use client";

// Tela Grupos (`/grupos`): CRUD de grupos de produtos (criar, renomear, trocar
// cor, excluir). Grupo é só um nome + cor, independente do supervisor; os
// produtos são atribuídos aos grupos na tela Produtos.

import { useStore } from "@/components/Store";
import { CadastroNomeCor } from "@/components/CadastroNomeCor";

export default function GruposPage() {
  const { grupos, addGrupo, updateGrupo, removeGrupo, mapaGrupos, carregado } = useStore();
  return (
    <CadastroNomeCor
      textos={{
        titulo: "Grupos",
        descricao: "Crie grupos de produtos e defina suas cores. Os produtos entram nos grupos pela tela Produtos.",
        novo: "Novo grupo",
        placeholder: "Nome do grupo…",
        vazioTitulo: "Nenhum grupo ainda",
        vazioTexto: "Adicione o primeiro grupo acima para começar.",
        confirmarRemocao: (nome) => `Remover "${nome}"? Os produtos desse grupo ficarão sem grupo.`,
      }}
      itens={grupos}
      mapa={mapaGrupos}
      carregado={carregado}
      onAdd={addGrupo}
      onUpdate={updateGrupo}
      onRemove={removeGrupo}
    />
  );
}
