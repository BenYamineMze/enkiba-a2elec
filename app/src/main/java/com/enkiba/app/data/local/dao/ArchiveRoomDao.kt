package com.enkiba.app.data.local.dao

import androidx.room.Dao
import androidx.room.Query
import androidx.room.Transaction

/** Lignes archivées par une clôture de période : retirées de la base locale (elles restent sur le serveur). */
@Dao
interface ArchiveRoomDao {

    @Transaction
    fun removeSale(saleId: String) {
        deleteSaleItemCosts(saleId)
        deleteSaleReturns(saleId)
        deleteSaleItems(saleId)
        deleteSale(saleId)
    }

    @Query("DELETE FROM sale_item_costs WHERE sale_item_id IN (SELECT id FROM sale_items WHERE sale_id = :saleId)")
    fun deleteSaleItemCosts(saleId: String)

    @Query("DELETE FROM sale_returns WHERE sale_id = :saleId")
    fun deleteSaleReturns(saleId: String)

    @Query("DELETE FROM sale_items WHERE sale_id = :saleId")
    fun deleteSaleItems(saleId: String)

    @Query("DELETE FROM sales WHERE id = :saleId")
    fun deleteSale(saleId: String)

    @Transaction
    fun removeSaleItem(itemId: String) {
        deleteItemCost(itemId)
        deleteItem(itemId)
    }

    @Query("DELETE FROM sale_item_costs WHERE sale_item_id = :itemId")
    fun deleteItemCost(itemId: String)

    @Query("DELETE FROM sale_items WHERE id = :itemId")
    fun deleteItem(itemId: String)

    @Query("DELETE FROM sale_returns WHERE id = :returnId")
    fun removeReturn(returnId: String)

    @Transaction
    fun removeQuote(quoteId: String) {
        deleteQuoteItems(quoteId)
        deleteQuote(quoteId)
    }

    @Query("DELETE FROM quote_items WHERE quote_id = :quoteId")
    fun deleteQuoteItems(quoteId: String)

    @Query("DELETE FROM quotes WHERE id = :quoteId")
    fun deleteQuote(quoteId: String)

    @Query("DELETE FROM quote_items WHERE id = :itemId")
    fun removeQuoteItem(itemId: String)

    /** Ventes, retours et devis encore présents localement avant [until] (aperçu d'une clôture). */
    @Query("SELECT COUNT(*) FROM sales WHERE sale_date < :until")
    fun salesBefore(until: String): Int

    @Query(
        "SELECT COALESCE(SUM(s.total_price - COALESCE((SELECT SUM(r.refund_amount) FROM sale_returns r WHERE r.sale_id = s.id), 0)), 0) " +
            "FROM sales s WHERE s.deleted_at IS NULL AND s.sale_date < :until"
    )
    fun netBefore(until: String): Double

    @Query("SELECT MIN(sale_date) FROM sales WHERE sale_date < :until")
    fun firstSaleBefore(until: String): String?
}
