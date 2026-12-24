// Exclusão completa de uma conta (usada pelo próprio jogador e pelo painel de administração).
// Tudo ou nada: se algo falhar, nada é apagado.
export async function deleteAccount(sql, id, sub) {
    const exists = async t => !!(await sql`SELECT to_regclass(${t}) AS r`)[0].r;
    const steps = [];
    if (id) {
      steps.push(sql`DELETE FROM care_events WHERE actor_id=${id} OR pet_id IN (SELECT id FROM pets WHERE owner_id=${id})`);
      steps.push(sql`DELETE FROM waste WHERE pet_id IN (SELECT id FROM pets WHERE owner_id=${id})`);
      steps.push(sql`DELETE FROM visits WHERE visitor_id=${id} OR host_id=${id}`);
      steps.push(sql`DELETE FROM friendships WHERE requester=${id} OR recipient=${id}`);
      if (await exists('presence')) steps.push(sql`DELETE FROM presence WHERE player_id=${id}`);   // só quando a própria conta é apagada
      if (await exists('kart_room_members')) { steps.push(sql`DELETE FROM kart_room_members WHERE player_id=${id} OR room_id IN (SELECT id FROM kart_rooms WHERE host_id=${id})`); steps.push(sql`DELETE FROM kart_rooms WHERE host_id=${id}`); }
      if (await exists('kart_challenges')) steps.push(sql`DELETE FROM kart_challenges WHERE from_id=${id} OR to_id=${id}`);
      for (const t of ['kart_runs', 'inventory', 'daily_rewards', 'achievements', 'mission_claims', 'album', 'tricks', 'minigame_plays', 'walks', 'garden_plots']) if (await exists(t)) steps.push(sql.query(`DELETE FROM ${t} WHERE owner_id=$1`, [id]));
      if (await exists('push_subs')) steps.push(sql`DELETE FROM push_subs WHERE owner_id=${id}`);
      if (await exists('reactions')) steps.push(sql`DELETE FROM reactions WHERE player_id=${id} OR host_id=${id}`);
      if (await exists('feedback')) steps.push(sql`DELETE FROM feedback WHERE player_id=${id}`);
      if (await exists('gifts')) steps.push(sql`DELETE FROM gifts WHERE sender=${id} OR recipient=${id}`);
      steps.push(sql`DELETE FROM pets WHERE owner_id=${id}`);
      steps.push(sql`DELETE FROM players WHERE id=${id}`);
    }
    if (sub && await exists('sessions')) steps.push(sql`DELETE FROM sessions WHERE google_subject=${sub}`);
    // Tudo ou nada: se algo falhar, nada é apagado.
    if (sql.transaction) await sql.transaction(steps); else for (const s of steps) await s;
}
