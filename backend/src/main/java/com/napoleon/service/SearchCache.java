package com.napoleon.service;

import com.napoleon.config.NapoleonProperties;
import com.napoleon.dto.SearchResultDto;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.LongSupplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Recent search results. Repeating a search (back/forward, returning to the search page, the same
 * query again) then skips the query embedding and the cross-encoder, which are nearly all of a
 * search's time.
 *
 * <p>Results go stale only when the searchable data changes: a file is indexed, re-indexed,
 * re-embedded or deleted. Those paths call {@link #invalidate()}, which empties the cache once their
 * transaction has committed. A search that was already running when that happened may have read the
 * old data, so it does not store its result: {@link #put} only stores results whose search started
 * after the last invalidation. The TTL is a safety net for changes made outside the application.
 */
@Component
public class SearchCache {

    static final int MAX_ENTRIES = 500;

    /** Everything a search's results depend on besides the indexed data. */
    public record Key(String query, Long mediaId, int limit) {}

    private record Entry(List<SearchResultDto> results, long storedAtNanos) {}

    private final long ttlNanos;
    private final LongSupplier nanoClock;
    /** Access-ordered, so the least recently used entry is dropped first. */
    private final Map<Key, Entry> entries = new LinkedHashMap<>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Key, Entry> eldest) {
            return size() > MAX_ENTRIES;
        }
    };
    /** Bumped by every invalidation. */
    private long generation;

    @Autowired
    public SearchCache(NapoleonProperties props) {
        this(props.search().cacheTtl(), System::nanoTime);
    }

    SearchCache(Duration ttl, LongSupplier nanoClock) {
        this.ttlNanos = ttl.toNanos();
        this.nanoClock = nanoClock;
    }

    public boolean enabled() {
        return ttlNanos > 0;
    }

    public synchronized Optional<List<SearchResultDto>> get(Key key) {
        Entry e = entries.get(key);
        if (e == null) {
            return Optional.empty();
        }
        if (nanoClock.getAsLong() - e.storedAtNanos() > ttlNanos) {
            entries.remove(key);
            return Optional.empty();
        }
        return Optional.of(e.results());
    }

    /** Read before searching and pass to {@link #put}. */
    public synchronized long generation() {
        return generation;
    }

    /** Stores results, unless the data changed since the search started (its generation is old). */
    public synchronized void put(Key key, List<SearchResultDto> results, long generationAtStart) {
        if (enabled() && generationAtStart == generation) {
            entries.put(key, new Entry(List.copyOf(results), nanoClock.getAsLong()));
        }
    }

    /**
     * Drops every entry. Inside a transaction this happens after it commits: clearing earlier would
     * let a search running in between cache the old data again.
     */
    public void invalidate() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    clear();
                }
            });
        } else {
            clear();
        }
    }

    private synchronized void clear() {
        generation++;
        entries.clear();
    }
}
