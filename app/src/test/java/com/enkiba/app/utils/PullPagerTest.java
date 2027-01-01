package com.enkiba.app.utils;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.TreeSet;

/** Pagination de la synchro : aucune ligne perdue, même quand beaucoup partagent un horodatage. */
public class PullPagerTest {

    private static final String EPOCH = "1970-01-01T00:00:00+00:00";
    private static final int PAGE = 5;

    private final List<String[]> server = new ArrayList<>(); // {horodatage, id}
    private final TreeSet<String> received = new TreeSet<>();
    private String cursor = EPOCH;
    private int calls;

    private void rows(String second, int from, int count) {
        for (int i = from; i < from + count; i++) {
            server.add(new String[]{"2027-01-01T10:00:" + second + "+00:00", String.format("%03d", i)});
        }
    }

    /** Imite PostgREST : filtres, tri (horodatage, id) et limite. */
    private List<String[]> page(String since, String after) {
        assertTrue("boucle sans fin", ++calls < 50);
        String op = since.substring(0, since.indexOf('.'));
        String ts = since.substring(since.indexOf('.') + 1);
        List<String[]> out = new ArrayList<>();
        for (String[] r : server) {
            int c = SynchronizationManager.compareTimestamps(r[0], ts);
            boolean keep = op.equals("gte") ? c >= 0 : op.equals("gt") ? c > 0 : c == 0;
            if (keep && (after == null || r[1].compareTo(after.substring(3)) > 0)) out.add(r);
        }
        out.sort((a, b) -> a[0].equals(b[0]) ? a[1].compareTo(b[1]) : a[0].compareTo(b[0]));
        return out.subList(0, Math.min(PAGE, out.size()));
    }

    private void pull() throws Exception {
        PullPager.pull(cursor, PAGE, this::page, r -> r[0], r -> r[1], r -> received.add(r[1]), c -> cursor = c);
    }

    @Test
    public void plusDUnePageAuMemeHorodatage() throws Exception {
        Collections.addAll(server, new String[]{"2027-01-01T09:00:00+00:00", "900"});
        rows("01", 0, 17);
        rows("02", 100, 3);
        pull();
        assertEquals(21, received.size());
        assertEquals("2027-01-01T10:00:02+00:00", cursor);
    }

    @Test
    public void multipleExactDeLaPageEtRienApres() throws Exception {
        rows("01", 0, PAGE * 2);
        pull();
        assertEquals(PAGE * 2, received.size());
        // Une nouvelle ligne arrive ensuite : elle est bien reçue
        rows("03", 50, 1);
        pull();
        assertTrue(received.contains("050"));
    }

    @Test
    public void horodatagesDifferents() throws Exception {
        for (int i = 10; i < 40; i++) rows(String.valueOf(i), i, 1);
        pull();
        assertEquals(30, received.size());
    }

    @Test
    public void refusDuServeurGardeLeCurseur() throws Exception {
        PullPager.pull(EPOCH, PAGE, (s, a) -> null, (String[] r) -> r[0], r -> r[1], r -> { }, c -> cursor = "modifié");
        assertEquals(EPOCH, cursor);
    }
}
