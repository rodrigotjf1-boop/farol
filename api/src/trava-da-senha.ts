// =====================================================================
// A trava por conta das senhas (AG0 do plano de agentes da DMS, A21)
// =====================================================================
// O limite por endereço de quem chama não segura quem troca de endereço:
// cada conta conta as próprias senhas erradas e trava por um prazo, que
// passa sozinho. Vale em TODA porta que confere senha de pessoa — a regra
// é uma só, aqui, e a régua é a da família DMS (a mesma do Regem, do
// GoGeM e do Orzuni):
//
//   • a tentativa é RESERVADA antes de conferir a senha, na MESMA
//     instrução que confere o teto: vinte pedidos ao mesmo tempo numa
//     conta a uma errada do teto conferem UMA senha — a reserva que chega
//     ao teto já fecha a porta para as outras enquanto confere;
//   • o acerto zera a conta (apaga a linha); a errada fica contada (a
//     reserva já é o erro);
//   • travada, a porta recusa SEM conferir a senha — quem acertasse
//     durante a trava não ficaria sabendo — e gasta o tempo de uma
//     conferência (`gastarTempoDeSenha`), para a resposta não denunciar a
//     trava pelo relógio;
//   • sem desbloqueio antes do prazo.
//
// A chave é o id de uma conta que EXISTE (`senha_tentativa`, migration
// 064): quem digita e-mails inventados não cria linha. A reserva roda no
// pool, FORA de qualquer transação que a recusa desfaça.
// =====================================================================

import type pg from 'pg';

import { conferirSenha } from './senha.js';

export type PortaDaSenha = 'entrada' | 'confirmacao';

export type ReguaDaTrava = {
  /** Quantas senhas erradas travam. */
  erros: number;
  /** Quanto tempo a porta fica travada. */
  minutos: number;
  /** Com janela: a conta recomeça quando a última errada passou disto. Sem janela (nulo): só o acerto zera. */
  janelaMin: number | null;
};

/**
 * O login do console: 10 erradas seguidas travam a conta por 15 minutos. Passado o prazo, sem acerto no meio, cada
 * nova errada trava outros 15 (a conta não recomeça sozinha).
 */
export const REGUA_DA_ENTRADA: Readonly<ReguaDaTrava> = Object.freeze({ erros: 10, minutos: 15, janelaMin: null });

/**
 * A senha conferida DENTRO da sessão (criar e renovar o acesso de outro sistema), contada em quem pede: 5 erradas em
 * 15 minutos travam a confirmação por 15 minutos.
 */
export const REGUA_DA_CONFIRMACAO: Readonly<ReguaDaTrava> = Object.freeze({ erros: 5, minutos: 15, janelaMin: 15 });

/** A vez de conferir uma senha: reservada (com quantas erradas a conta terá se esta errar) ou recusada pela trava. */
export type VezDaSenha = { reservou: true; erros: number; travou: boolean } | { reservou: false; travadaAte: Date | null };

/** O que a trava usa do banco: o pool (ou um cliente FORA de transação). */
export type BancoDaTrava = Pick<pg.Pool, 'query'>;

/**
 * Reserva a tentativa de conferir uma senha nesta porta e conta. UMA instrução: soma a errada (provisória), confere o
 * teto e, no teto, já fecha a porta — tudo só se ela não estiver travada. Sem linha de volta = travada (nada foi
 * reservado).
 */
export async function reservarTentativa(
  db: BancoDaTrava,
  porta: PortaDaSenha,
  usuarioId: string,
  regua: Readonly<ReguaDaTrava>,
): Promise<VezDaSenha> {
  for (let volta = 0; volta < 2; volta += 1) {
    const reservada = await db.query<{ erros: number }>(
      `insert into senha_tentativa as t (porta, usuario_id, erros, ultimo_erro_em, travada_ate)
       values ($1, $2, 1, now(), case when 1 >= $3::int then now() + make_interval(mins => $4::int) end)
       on conflict (porta, usuario_id) do update
          set erros = case when $5::int is not null and t.ultimo_erro_em < now() - make_interval(mins => $5::int)
                           then 1 else t.erros + 1 end,
              ultimo_erro_em = now(),
              travada_ate = case when (case when $5::int is not null and t.ultimo_erro_em < now() - make_interval(mins => $5::int)
                                            then 1 else t.erros + 1 end) >= $3::int
                                 then now() + make_interval(mins => $4::int) end
        where t.travada_ate is null or t.travada_ate <= now()
       returning erros`,
      [porta, usuarioId, regua.erros, regua.minutos, regua.janelaMin],
    );
    const linha = reservada.rows[0];
    if (linha) {
      const erros = Number(linha.erros);
      return { reservou: true, erros, travou: erros >= regua.erros };
    }
    // Travada: lê até quando, só para dizer o prazo a quem já está dentro da sessão (a decisão já foi tomada na
    // instrução de cima).
    const t = await db.query<{ travada_ate: Date | null }>(
      'select travada_ate from senha_tentativa where porta = $1 and usuario_id = $2',
      [porta, usuarioId],
    );
    const travada = t.rows[0];
    if (travada) return { reservou: false, travadaAte: travada.travada_ate ? new Date(travada.travada_ate) : null };
    // A linha sumiu entre as duas instruções: só o ACERTO a apaga, então a conta não está mais travada — reserva de
    // novo (a errada desta vez também conta).
  }
  // Duas vezes travada e apagada no meio: a conta acertou duas vezes neste instante — esta segue como a primeira.
  return { reservou: true, erros: 0, travou: false };
}

/** O acerto: a conta zera e a trava sai. */
export async function zerarTentativas(db: BancoDaTrava, porta: PortaDaSenha, usuarioId: string): Promise<void> {
  await db.query('delete from senha_tentativa where porta = $1 and usuario_id = $2', [porta, usuarioId]);
}

/**
 * A vez reservada que NÃO foi uma errada, mas também não abriu a porta (a senha certa de uma conta desativada). NÃO
 * zera: só devolve a vez, se ninguém reservou depois (o mesmo número de erradas); a trava que esta vez armou sai junto —
 * antes dela a conta não estava travada, senão não haveria vez.
 */
export async function devolverTentativa(db: BancoDaTrava, porta: PortaDaSenha, usuarioId: string, vez: VezDaSenha): Promise<void> {
  if (!vez.reservou || vez.erros <= 0) return;
  await db.query(
    'update senha_tentativa set erros = erros - 1, travada_ate = null where porta = $1 and usuario_id = $2 and erros = $3',
    [porta, usuarioId, vez.erros],
  );
}

// O resumo de uma senha que não é de ninguém, com os MESMOS parâmetros das guardadas (`senha.ts`): conferir contra ele
// gasta o tempo de uma conferência de verdade.
const RESUMO_QUE_NUNCA_CONFERE =
  'scrypt$131072$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' +
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

/** Gasta o tempo de conferir uma senha, sem conferir nada: a conta que não existe e a travada respondem no tempo da errada. */
export async function gastarTempoDeSenha(senha: unknown): Promise<void> {
  await conferirSenha(typeof senha === 'string' ? senha : '', RESUMO_QUE_NUNCA_CONFERE);
}

/** Os minutos que faltam da trava (no mínimo 1), pelo instante gravado. */
export function minutosQueFaltam(travadaAte: Date | null, regua: Readonly<ReguaDaTrava>, agora = Date.now()): number {
  if (!travadaAte) return regua.minutos;
  return Math.max(1, Math.ceil((travadaAte.getTime() - agora) / 60_000));
}

/**
 * A confirmação travada, dentro da sessão (quem pede já está dentro, então pode saber do prazo): 423 com o código
 * próprio — nem 429 (a tela lê como "chamadas demais") nem 401 (a tela lê como sessão vencida).
 */
export function recusaDaConfirmacaoTravada(travadaAte: Date | null): { erro: 'senha_travada'; mensagem: string; ate: string | null } {
  const min = minutosQueFaltam(travadaAte, REGUA_DA_CONFIRMACAO);
  return {
    erro: 'senha_travada',
    mensagem: `senha errada vezes demais: a confirmação com senha fica travada por ${min} ${min === 1 ? 'minuto' : 'minutos'}`,
    ate: travadaAte ? travadaAte.toISOString() : null,
  };
}
