# Falcon: regras pra mexer no app

## Manual de agente pessoal (sempre em dia)
Ajustes › 📖 Manual de agente pessoal é o que o agente de IA do Élton (Muse) lê pra saber usar o app.
O texto fica em `js/manual-agente.js`.

- Criou, mudou ou tirou uma função? Atualize o capítulo dela no manual, no mesmo PR ou commit.
- Mudou o nome de um botão? Troque também o `[[nome]]` no manual.
- Arquivo novo em `js/`? Ponha no cabeçalho do capítulo que explica ele.
- Capítulo novo leva, embaixo do título, uma linha entre parênteses com o que ele explica (vai pro índice).
- Parte nova que a pessoa liga ou cadastra? Ponha também em `js/manual-pessoal.js` (resumo do que ela usa, só leitura, sem valores).
- Escreva simples, em passos, com os nomes que aparecem na tela.
- O manual abre sem login e o repositório é público: nada de chave, cliente ou dado de usuário.
- Antes de subir, rode `node testes/manual/conferir.mjs origin/main`. A Action "Manual em dia" roda o mesmo teste.
