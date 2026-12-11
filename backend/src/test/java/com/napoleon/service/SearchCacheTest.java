package com.napoleon.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.napoleon.dto.SearchResultDto;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class SearchCacheTest {

    long now = 0;
    final SearchCache cache = new SearchCache(Duration.ofMinutes(10), () -> now);
    final SearchCache.Key key = new SearchCache.Key("budget", null, 10);
    final List<SearchResultDto> results = List.of(
            new SearchResultDto(1L, 2L, "a.mp4", 31.0, 35.0, 30.0, 60.0, "the Q3 budget", 0.8));

    @Test
    void storedResultsAreReturnedForTheSameKeyOnly() {
        cache.put(key, results, cache.generation());

        assertThat(cache.get(key)).contains(results);
        assertThat(cache.get(new SearchCache.Key("budget", 7L, 10))).isEmpty();
        assertThat(cache.get(new SearchCache.Key("budget", null, 5))).isEmpty();
    }

    @Test
    void entriesExpireAfterTheTtl() {
        cache.put(key, results, cache.generation());
        now += Duration.ofMinutes(10).toNanos();
        assertThat(cache.get(key)).isPresent();
        now += 1;
        assertThat(cache.get(key)).isEmpty();
    }

    @Test
    void invalidateDropsEverything() {
        cache.put(key, results, cache.generation());
        cache.invalidate();
        assertThat(cache.get(key)).isEmpty();
    }

    @Test
    void aSearchThatOverlappedAnInvalidationDoesNotStoreItsResults() {
        long startedAt = cache.generation();
        cache.invalidate(); // e.g. a file finished indexing while the search was running
        cache.put(key, results, startedAt);
        assertThat(cache.get(key)).isEmpty();
    }

    @Test
    void insideATransactionTheCacheIsEmptiedOnlyAfterCommit() {
        cache.put(key, results, cache.generation());
        TransactionSynchronizationManager.initSynchronization();
        try {
            cache.invalidate();
            assertThat(cache.get(key)).as("not committed yet").isPresent();

            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            assertThat(cache.get(key)).isEmpty();
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void zeroTtlDisablesCaching() {
        SearchCache off = new SearchCache(Duration.ZERO, () -> now);
        off.put(key, results, off.generation());
        assertThat(off.enabled()).isFalse();
        assertThat(off.get(key)).isEmpty();
    }

    @Test
    void leastRecentlyUsedEntryIsDroppedWhenFull() {
        long g = cache.generation();
        for (int i = 0; i < SearchCache.MAX_ENTRIES; i++) {
            cache.put(new SearchCache.Key("q" + i, null, 10), results, g);
        }
        cache.get(new SearchCache.Key("q0", null, 10)); // q0 is now the most recently used
        cache.put(key, results, g);

        assertThat(cache.get(new SearchCache.Key("q0", null, 10))).isPresent();
        assertThat(cache.get(new SearchCache.Key("q1", null, 10))).isEmpty();
        assertThat(cache.get(key)).isPresent();
    }
}
