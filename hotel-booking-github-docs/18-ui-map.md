# 18 — Mapa de Telas

## Cliente

### Públicas

- Home
- Pesquisa
- Resultados (`/search`: painel de filtros RF034-041 ao lado no desktop e em drawer no mobile, aplicado por botão e voltando à página 1; chips dos filtros ativos e "Limpar filtros", que mantém destino, datas e hóspedes; comodidades do painel = globais ativas; distância pela localização do navegador, arredondada a 3 casas, com raio de 5 a 100 km; preço só com datas; nova pesquisa mantém os filtros; seletor "Ordenar por" RF042-046, padrão relevância, ordenações por preço desabilitadas sem datas, distância pela origem da URL ou pela localização do navegador, com mensagem se negada)
- Mapa (em `/search`, alternância Lista/Mapa em estado local, padrão lista; marcadores só dos resultados da página atual com coordenadas, os demais ficam só na lista com aviso; clique no marcador abre mini-card com foto, nome, nota, preço por noite e link; tiles e atribuição OpenStreetMap, RF047-048)
- Página do hotel (`/hotels/[id]`, sem login, só hotel publicado, 404 nos demais: galeria com a capa primeiro, navegação por botões, miniaturas e setas do teclado; descrição, comodidades, regras de aceite "Permitido/Não permitido" com detalhes, políticas com o tipo, avaliação resumida, cards das unidades com link para `/units/[id]` e seção "Avaliações de hóspedes" (`#avaliacoes`, layout do Penpot): média geral e barras por critério; cards com inicial, "Mariana S.", "Hospedou-se em <mês> <ano>", estrela com a nota, comentário, fotos e vídeos, "Resposta de <hotel>" e comentários do autor; 5 por vez e "Ver todas as N avaliações" carrega as próximas na página; sem botão de editar; o autor logado vê "Adicionar comentário" com até 4 mídias)
- Página da unidade (`/units/[id]`, sem login, só unidade ativa de hotel publicado: endereço, mapa, telefones, horários, comodidades e quartos; com datas na URL mostra só os quartos livres no período, sem filtrar por hóspedes; links para o hotel e para `/rooms/[id]` mantendo as datas da busca)
- Página do quarto (`/rooms/[id]`, sem login: fotos do tipo, camas, capacidade, área, andar, comodidades do tipo e do quarto, horários da unidade, preço por noite; com datas na URL mostra o resumo calculado no servidor (noites × preço, taxa, total) e a disponibilidade; "Reservar" adiciona ao carrinho do navegador e mostra "No carrinho"; o carrinho guarda uma estadia de uma unidade, até 20 quartos, e pede confirmação antes de trocar de estadia)
- Login
- Cadastro

### Autenticadas

- Checkout / reserva (`/checkout`: lê o carrinho do navegador; resumo por quarto e total calculados no servidor; quartos que deixaram de estar disponíveis aparecem marcados e precisam ser removidos; hóspedes por quarto com CPF e capacidade; ao confirmar cria o hold e a reserva, e `ROOM_NOT_AVAILABLE` volta ao carrinho com aviso; depois mostra a contagem do hold pelo `holdExpiresAt` do servidor (aviso aos 2 min; expirado esconde o total e leva de volta à busca); link "Carrinho" no menu do cliente)
- Pagamento (no `/checkout`, abaixo da contagem do hold, depois de criada a reserva: forma de pagamento (crédito, débito, PIX) e parcelas só no crédito até o `maxInstallments` da reserva; `POST /api/payments/create-intent` e Stripe Payment Element (`@stripe/stripe-js`, chave `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` só `pk_test_`), dados do cartão só no Stripe; recusa mostra a mensagem e mantém a contagem; "Pagamento confirmado" só quando `GET /api/reservations/:id` responde `CONFIRMED` (webhook))
- Confirmação (`/reservations/[id]/confirmation`, `return_url` do Stripe e link do pagamento: estado pelo `GET /api/reservations/:id`; confirmada só com status confirmado no servidor; pendente faz polling curto (2 s, até 30 tentativas) e depois manda ver em Minhas reservas; recusada com hold expirado, reserva cancelada ou `redirect_status=failed` do Stripe com a reserva ainda pendente)
- Minhas reservas
- Detalhe da reserva
- Alterar reserva (no detalhe da reserva, até 24 h antes do check-in: hóspedes ou datas; datas mantêm os quartos ativos; CPF informado de novo; confirmação mostra o reembolso por quarto pago e o novo pagamento)
- Cancelar quarto (no detalhe, por quarto ativo: confirmação com motivo e resumo do reembolso, integral até 24 h antes e nenhum depois ou sem pagamento)
- Favoritos
- Listas de favoritos
- Avaliações (no detalhe da reserva, por quarto `COMPLETED` sem avaliação: "Avaliar estadia" abre estrelas 1-5 da nota geral e dos 5 critérios, comentário e até 4 mídias (JPG; MP4, WebM ou MOV de até 10 s, conferidos no navegador); a avaliação é criada antes das mídias, e mídia recusada só gera aviso; quarto avaliado mostra "Avaliada" e link para as avaliações do hotel)
- Notificações
- Perfil

## Gestor

- Dashboard
- Financeiro (`/manager/finance`: receita bruta, comissão da plataforma e valor líquido por período e hotel; filtros reutilizados do dashboard do gestor)
- Meus hotéis
- Criar hotel
- Editar hotel
- Gestores do hotel
- Regras de aceitação e políticas
- Unidades
- Criar unidade
- Tipos de acomodação
- Quartos
- Calendário de disponibilidade (`/manager/hotels/[id]/availability?unit&room&month=AAAA-MM`, aba "Calendário": mês de domingo a sábado por unidade, contagem de quartos livres/reservados/bloqueados por dia ou estado de um quarto; reservado = item `CONFIRMED` ou `PENDING_PAYMENT` com hold ativo; bloqueado = bloqueio de unidade ou quarto, quarto com status diferente de `AVAILABLE` ou tipo inativo; o dia do check-out fica livre; lista os bloqueios do mês, cria (unidade ou quarto, com motivo) e remove, só com o hotel em `DRAFT` ou `PUBLISHED`)
- Preços
- Promoções (`/manager/promotions?hotelId&page`: um hotel por vez, o primeiro por padrão, 10 por página; card com nome, desconto por diária, status (ativa, agendada, inativa, expirada), validade, período de hospedagem, mínimo de noites, subtotal mínimo, usos e alvos; criar e editar no próprio card (percentual 1–70% ou valor fixo ≥ R$ 1,00 por diária, alvos hotel/unidade/tipo/quarto do hotel), ativar e desativar sem confirmação; criar, editar e ativar só com o hotel em `DRAFT` ou `PUBLISHED`, desativar sempre; promoção expirada não é ativada; o checkout mostra o desconto separado por quarto com o nome da promoção)
- Reservas (`/manager/reservations?hotelId&unitId&status&from&to&page`: lista paginada de um hotel por vez, o primeiro por padrão; período = estadias que passam por ele; detalhe em `/manager/reservations/[id]` com estadia, quartos, hóspedes e valores/situação do pagamento; ações com confirmação: cancelar quarto com motivo, habilitado só até 48 h antes do check-in, no-show a partir do check-in e concluir a partir do check-out; erro do servidor recarrega o estado)
- Avaliações e denúncias (`/manager/reviews?hotelId&page`, sem board no Penpot, segue a tela de reservas: um hotel por vez, o primeiro por padrão, 10 por página, mais novas primeiro, inclusive as ocultas; card igual ao da página do hotel com "Oculta na página do hotel" e o status da própria denúncia (em análise, aceita: avaliação oculta, rejeitada: avaliação mantida); "Responder" só sem resposta, só texto, uma por avaliação; "Denunciar" só sem denúncia do gestor, com confirmação e motivo obrigatório; conflito do servidor mostra a mensagem e recarrega)
- Financeiro
- Analytics
- Notificações

## Administrador

- Dashboard global
- Hotéis em análise
- Hotel detalhado
- Hotéis bloqueados
- Usuários
- Gestores
- Reservas (`/admin/reservations?status&code&page`: todas as reservas, mais recentes primeiro, com cliente, hotel, período, status e total; detalhe em `/admin/reservations/[id]` somente leitura com cliente, estadia, quartos, hóspedes, pagamentos e reembolsos de cada pagamento; ação "Alterar reserva" do `PATCH /api/admin/reservations/:id` com motivo obrigatório e confirmação, só quando a alteração é permitida)
- Pagamentos (`/admin/payments?status&page`: somente leitura, todas as tentativas, mais recentes primeiro, com reserva, método, parcelas, valor e status)
- Reembolsos (`/admin/refunds?status&page`: somente leitura, mais recentes primeiro, com reserva, hotel, unidade, quarto, valor e status; `FAILED` destaca a falha e aponta para Jobs com erro)
- Denúncias (`/admin/reports?status&page`: lista paginada por status `PENDING` (padrão), `ACCEPTED` ou `REJECTED`, mais antigas primeiro; cada item mostra hotel, gestor que denunciou, motivo, nota e comentário da avaliação e link para a página pública do hotel; denúncia pendente tem "Ocultar avaliação" (aceita) e "Manter avaliação" (rejeita), com confirmação e motivo obrigatório)
- Auditoria
- Analytics global
- Notificações


## Componentes transversais

- Upload de mídia Cloudinary
- Seletor/preview de mapa Leaflet
- Histórico de jobs com erro para administrador
- Confirmação de ações administrativas críticas

## Mapa de rotas

Toda página protegida autoriza no servidor relendo o usuário no banco (doc 15): sem sessão redireciona para `/login`; com papel errado responde 404 (`notFound()`), sem revelar que a rota existe. Não há hierarquia de papéis: o ADMIN só acessa a área do cliente ou do gestor se for listado explicitamente (hoje não é).

| Rota | Quem acessa | Guard |
|---|---|---|
| `/`, `/search`, `/hotels/[id]`, `/units/[id]`, `/rooms/[id]` | Todos | nenhum |
| `/login`, `/register` | Visitante (logado vai para `callbackUrl`) | `redirectSignedInUser` |
| `/forgot-password`, `/reset-password` | Todos | nenhum |
| `/profile`, `/notifications` | Qualquer papel logado | `requirePageAuth()` na página |
| `/checkout`, `/reservations`, `/reservations/[id]`, `/reservations/[id]/confirmation`, `/favorites` | CUSTOMER | layout `src/app/(customer)/layout.jsx` com `requirePageRole([CUSTOMER])` |
| `/manager/**` | MANAGER | layout `src/app/(manager)/manager/layout.jsx` com `requirePageRole([MANAGER])` |
| `/admin/**` | ADMIN | layout `src/app/(admin)/admin/layout.jsx` com `requirePageRole([ADMIN])` |

As páginas autenticadas do cliente ficam dentro do grupo `(customer)`; as públicas ficam fora dele.

### Menu por papel

O `Header` mostra os links de `getNavigationItems(role)` (`src/components/layout/navigation-links.js`); as áreas do gestor e do administrador têm um menu lateral próprio. As telas por hotel (editar hotel, gestores, regras e políticas, unidades, tipos, quartos, calendário, preços) ficam dentro de `/manager/hotels/[id]` e não entram no menu.

- Visitante: Entrar (`/login`), Cadastrar (`/register`).
- O sino de notificações no cabeçalho abre `/notifications` para qualquer papel autenticado. A central mostra todas ou só as não lidas, com paginação e ações para marcar uma ou todas como lidas. O contador consulta a API a cada 60 segundos enquanto a aba estiver visível e se atualiza após as ações.
- Cliente: Minhas reservas (`/reservations`), Favoritos (`/favorites`), Notificações (`/notifications`), Meu perfil (`/profile`).
- Gestor: Painel do gestor (`/manager`), Notificações, Meu perfil. Menu da área: Painel (`/manager`), Meus hotéis (`/manager/hotels`), Reservas (`/manager/reservations`), Avaliações (`/manager/reviews`, inclui denúncias), Promoções (`/manager/promotions`), Financeiro (`/manager/finance`), Analytics (`/manager/analytics`).
- Administrador: Painel admin (`/admin`), Notificações, Meu perfil. Menu da área: Painel (`/admin`), Hotéis (`/admin/hotels`, em análise e bloqueados por filtro de status; detalhe somente leitura em `/admin/hotels/:id` com aprovar, solicitar correções, bloquear e desbloquear, sempre com motivo), Usuários (`/admin/users`, inclui gestores), Reservas (`/admin/reservations`), Pagamentos (`/admin/payments`), Reembolsos (`/admin/refunds`), Denúncias (`/admin/reports`), Auditoria (`/admin/audit`), Jobs com erro (`/admin/jobs`), Analytics (`/admin/analytics`).

Os itens cuja tela ainda não existe levam à página 404 até a tarefa da tela ser entregue. Erros inesperados mostram `src/app/error.jsx` (mensagem genérica e o `digest` como código, nunca a mensagem ou o stack) e rotas inexistentes `src/app/not-found.jsx`.
