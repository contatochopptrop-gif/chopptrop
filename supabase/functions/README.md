# Edge Functions do CHOPPTROP

As funções rodam no Supabase (projeto `chopptrop-2027`). Esta pasta guarda o código
das funções criadas ou alteradas pelo Claude, para histórico.

| Função | O que faz |
| --- | --- |
| `chopptrop-create-order` | Cria o pedido e o link de pagamento na InfinitePay. Desde 30/11/2026 envia `redirect_url` = `/chopptrop/meu-ingresso/`. |
| `chopptrop-confirm-payment` | Webhook da InfinitePay (e chamada da página Meu ingresso no retorno). Valida em `payment_check` e emite os ingressos. |
| `chopptrop-my-ticket` | Página Meu ingresso: CPF + data de nascimento → QR Code. Limite de 3 tentativas/15 min (`lookup_my_ticket`). |
| `chopptrop-ticket-delivery` | Admin: gera o QR para envio manual pelo WhatsApp (corrigido em 01/12/2026: parâmetro `required_permission`). |
| `chopptrop-admin-users` | Admin > Usuários: ações `create` (senha inicial), `set_permissions`, `reset_password`, `set_active` e `invite`. Só o administrador principal. |
| `chopptrop-checkin` | Check-in antigo (a portaria nova usa a função SQL `gate_checkin`). |

Para reverter o retorno automático: remover a linha `redirect_url` do `chopptrop-create-order`.
