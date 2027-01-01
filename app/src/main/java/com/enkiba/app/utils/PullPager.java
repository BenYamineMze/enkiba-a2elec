package com.enkiba.app.utils;

import java.io.IOException;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Function;

/**
 * Lecture par pages des lignes changées sur le serveur, triées par horodatage puis identifiant.
 *
 * Le filtre est "gte" (pas "gt") pour ne rien perdre entre deux pages au même horodatage ;
 * les lignes déjà reçues sont simplement réécrites. Quand une page entière porte le même
 * horodatage (grosse clôture, modification en masse), la suite est lue par identifiant :
 * l'horodatage seul ne permettrait plus d'avancer.
 */
final class PullPager {

    private PullPager() { }

    interface Fetcher<T> {
        /** @return la page, ou null si le serveur a refusé. `after` est null hors d'un horodatage partagé. */
        List<T> fetch(String since, String after) throws IOException;
    }

    static <T> void pull(String start, int pageSize, Fetcher<T> fetcher, Function<T, String> timestampOf,
                         Function<T, String> idOf, Consumer<T> apply, Consumer<String> saveCursor) throws IOException {
        String cursor = start;
        String since = "gte." + cursor;
        String after = null;
        while (true) {
            List<T> rows = fetcher.fetch(since, after);
            if (rows == null) return;
            String max = cursor;
            for (T row : rows) {
                apply.accept(row);
                String ts = timestampOf.apply(row);
                if (ts != null && SynchronizationManager.compareTimestamps(ts, max) > 0) max = ts;
            }
            boolean full = rows.size() >= pageSize;
            if (after != null && !full) {
                // Horodatage partagé lu en entier : on passe aux lignes suivantes
                since = "gt." + cursor;
                after = null;
                continue;
            }
            if (after == null) saveCursor.accept(max);
            if (!full) return;
            if (SynchronizationManager.compareTimestamps(max, cursor) == 0) {
                since = "eq." + cursor;
                after = "gt." + idOf.apply(rows.get(rows.size() - 1));
            } else {
                cursor = max;
                since = "gte." + cursor;
            }
        }
    }
}
