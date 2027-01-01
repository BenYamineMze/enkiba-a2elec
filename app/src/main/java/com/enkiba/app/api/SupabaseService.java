package com.enkiba.app.api;

import com.enkiba.app.models.AuditLogEntry;
import com.enkiba.app.models.ProductVisibilityRow;
import com.enkiba.app.models.StorefrontRow;
import com.enkiba.app.models.AuthResponse;
import com.enkiba.app.models.ChatMessageRow;
import com.enkiba.app.models.ClosingRow;
import com.enkiba.app.models.Client;
import com.enkiba.app.models.HouseRow;
import com.enkiba.app.models.IdRow;
import com.enkiba.app.models.InventoryCountRow;
import com.enkiba.app.models.InventorySessionRow;
import com.enkiba.app.models.Membership;
import com.enkiba.app.models.Product;
import com.enkiba.app.models.ProductCostRow;
import com.enkiba.app.models.SaleItemCostRow;
import com.enkiba.app.models.Profile;
import com.enkiba.app.models.Shop;
import com.enkiba.app.models.ShopMemberOverview;
import com.enkiba.app.models.ShopOverview;
import com.enkiba.app.models.Quote;
import com.enkiba.app.models.QuoteItem;
import com.enkiba.app.models.SaleHeader;
import com.enkiba.app.models.SaleItem;
import com.enkiba.app.models.SaleReturn;
import com.enkiba.app.models.ShopMember;
import com.google.gson.JsonObject;

import java.util.List;
import java.util.Map;

import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.DELETE;
import retrofit2.http.GET;
import retrofit2.http.Header;
import retrofit2.http.Headers;
import retrofit2.http.PATCH;
import retrofit2.http.POST;
import retrofit2.http.PUT;
import retrofit2.http.Path;
import retrofit2.http.Query;

public interface SupabaseService {

    // ======================================================================
    // 1. AUTHENTIFICATION ET PROFIL
    // ======================================================================

    @POST("auth/v1/token?grant_type=password")
    Call<AuthResponse> login(@Body Map<String, String> credentials);

    /** « Mot de passe oublié » : Supabase envoie un code par e-mail (réponse identique si l'adresse est inconnue). */
    @Headers("Content-Type: application/json")
    @POST("auth/v1/recover")
    Call<Void> recoverPassword(@Body JsonObject body);

    /** Vérifie le code reçu ({"type": "recovery", "email", "token"}) : renvoie une session temporaire. */
    @Headers("Content-Type: application/json")
    @POST("auth/v1/verify")
    Call<AuthResponse> verifyRecovery(@Body JsonObject body);

    /** Nouveau mot de passe de l'utilisateur du jeton ({"password"}). */
    @Headers("Content-Type: application/json")
    @PUT("auth/v1/user")
    Call<JsonObject> updatePassword(@Header("Authorization") String bearer, @Body JsonObject body);

    @GET("rest/v1/profiles")
    Call<List<Profile>> getProfile(@Query("id") String idFilter, @Query("select") String select);

    @GET("rest/v1/shop_members")
    Call<List<Membership>> getMemberships(@Query("user_id") String userIdFilter, @Query("select") String select);

    /** Boutique de l'utilisateur : nom et coordonnées (factures, devis, « Ma boutique »). */
    @GET("rest/v1/shops")
    Call<List<Shop>> getShop(@Query("id") String idFilter, @Query("select") String select);

    /** « Ma boutique » : la policy shops_update limite la modification à l'admin de la boutique. */
    @Headers({"Content-Type: application/json", "Prefer: return=representation"})
    @PATCH("rest/v1/shops")
    Call<List<Shop>> updateShop(@Query("id") String idFilter, @Body Map<String, Object> fields);

    /** Réglages du site vitrine (admin) ; mêmes policies que « Ma boutique ». */
    @GET("rest/v1/shops")
    Call<List<StorefrontRow>> getStorefront(@Query("id") String idFilter, @Query("select") String select);

    @Headers({"Content-Type: application/json", "Prefer: return=representation"})
    @PATCH("rest/v1/shops")
    Call<List<StorefrontRow>> updateStorefront(@Query("id") String idFilter, @Query("select") String select,
                                               @Body okhttp3.RequestBody fields);

    /** Maison interactive du site (admin). */
    @GET("rest/v1/shops")
    Call<List<HouseRow>> getHouse(@Query("id") String idFilter, @Query("select") String select);

    @Headers({"Content-Type: application/json", "Prefer: return=representation"})
    @PATCH("rest/v1/shops")
    Call<List<HouseRow>> updateHouse(@Query("id") String idFilter, @Query("select") String select,
                                     @Body okhttp3.RequestBody fields);

    /** Articles retirés du site. */
    @GET("rest/v1/products?storefront_visible=is.false&select=id")
    Call<List<IdRow>> getHiddenProducts(@Query("shop_id") String shopFilter);

    /** Article affiché ou non sur le site (admin). */
    @GET("rest/v1/products")
    Call<List<ProductVisibilityRow>> getProductVisibility(@Query("id") String idFilter, @Query("shop_id") String shopFilter,
                                                          @Query("select") String select);

    @Headers({"Content-Type: application/json", "Prefer: return=representation"})
    @PATCH("rest/v1/products")
    Call<List<ProductVisibilityRow>> updateProductVisibility(@Query("id") String idFilter, @Query("shop_id") String shopFilter,
                                                             @Query("select") String select, @Body Map<String, Object> fields);

    /** Photo d'un article (admin) : fichier public, nommé au hasard et jamais réécrit. */
    @Headers("Cache-Control: max-age=31536000")
    @POST("storage/v1/object/products/{path}")
    Call<Void> uploadProductPhoto(@Path(value = "path", encoded = true) String path, @Body okhttp3.RequestBody file);

    /** Mise à jour volontairement distincte de la synchro : elle ne passe jamais par les modifications en attente. */
    @Headers({"Content-Type: application/json", "Prefer: return=representation"})
    @PATCH("rest/v1/products")
    Call<List<Product>> updateProductImage(@Query("id") String idFilter, @Query("shop_id") String shopFilter,
                                           @Query("select") String select, @Body okhttp3.RequestBody fields);

    @DELETE("storage/v1/object/products/{path}")
    Call<Void> deleteProductPhoto(@Path(value = "path", encoded = true) String path);

    /** « Mon profil » : prénom, nom, téléphone (la policy limite à son propre profil). */
    @Headers({"Content-Type: application/json", "Prefer: return=representation"})
    @PATCH("rest/v1/profiles")
    Call<List<Profile>> updateMyProfile(@Query("id") String idFilter, @Body Map<String, Object> fields);

    // ======================================================================
    // 2. GESTION DES UTILISATEURS (Edge Functions)
    // ======================================================================

    @GET("rest/v1/shop_members")
    Call<List<ShopMember>> getShopMembers(
            @Query("shop_id") String shopIdFilter,
            @Query("select") String select);

    /** Super-administrateur : renvoie sa propre ligne, ou rien. */
    @GET("rest/v1/platform_admins")
    Call<List<JsonObject>> getPlatformAdmin(@Query("user_id") String userIdFilter, @Query("select") String select);

    /** Super-admin : toutes les boutiques avec leurs indicateurs. */
    @POST("rest/v1/rpc/shop_overview")
    Call<List<ShopOverview>> shopOverview(@Body JsonObject empty);

    /** Super-admin : membres d'une boutique ({"p_shop": "<uuid>"}). */
    @POST("rest/v1/rpc/shop_members_overview")
    Call<List<ShopMemberOverview>> shopMembersOverview(@Body JsonObject body);

    /** Super-admin : modification d'une boutique, dont suspended_at (null pour réactiver). */
    @Headers({"Content-Type: application/json", "Prefer: return=representation"})
    @PATCH("rest/v1/shops")
    Call<List<Shop>> patchShop(@Query("id") String idFilter, @Body JsonObject fields);

    /** Appartenances avec le nom de la boutique (vide si la boutique est suspendue). */
    @GET("rest/v1/shop_members")
    Call<List<JsonObject>> getMembershipsDetailed(@Query("user_id") String userIdFilter, @Query("select") String select);

    /** Admin de la boutique ou super-admin : rôle d'un membre ({"p_shop", "p_user", "p_role": "admin"|"seller"}). */
    @POST("rest/v1/rpc/set_member_role")
    Call<Void> setMemberRole(@Body JsonObject body);

    // Clôtures de période (admins) : liste, clôture, réouverture, fichiers dans le stockage « closings »
    @GET("rest/v1/period_closings")
    Call<List<ClosingRow>> getClosings(@Query("shop_id") String shopFilter, @Query("select") String select,
                                       @Query("order") String order);

    /** {"p_id", "p_shop", "p_until"} ; renvoie le nombre de ventes archivées. */
    @POST("rest/v1/rpc/close_period")
    Call<Integer> closePeriod(@Body JsonObject body);

    @POST("rest/v1/rpc/reopen_period")
    Call<Void> reopenPeriod(@Body JsonObject body);

    @POST("storage/v1/object/closings/{path}")
    Call<Void> uploadClosingFile(@Path(value = "path", encoded = true) String path, @Header("x-upsert") String upsert,
                                 @Body okhttp3.RequestBody file);

    @GET("storage/v1/object/closings/{path}")
    Call<okhttp3.ResponseBody> downloadClosingFile(@Path(value = "path", encoded = true) String path);

    /** Super-admin : se rattacher à une boutique comme admin ({"p_shop": "<uuid>"}). */
    @POST("rest/v1/rpc/join_shop_as_admin")
    Call<Void> joinShopAsAdmin(@Body JsonObject body);

    /** Super-admin : création d'une boutique et de son administrateur. */
    @POST("functions/v1/create-shop")
    Call<JsonObject> createShop(@Body JsonObject body);

    @POST("functions/v1/create-seller")
    Call<JsonObject> createSeller(@Body JsonObject body);

    @POST("functions/v1/set-seller-status")
    Call<JsonObject> setSellerStatus(@Body JsonObject body);

    @POST("functions/v1/update-seller")
    Call<JsonObject> updateSeller(@Body JsonObject body);

    // ======================================================================
    // 3. SYNCHRONISATION DESCENDANTE (PULL)
    // Incrémental : updated_at (ou created_at pour audit_log) >= curseur, trié, par pages.
    // since = "gte.<horodatage serveur>", order = "updated_at.asc,id.asc"
    // after = "gt.<identifiant>" à l'intérieur d'un même horodatage, sinon null (voir PullPager)
    // ======================================================================

    @GET("rest/v1/products")
    Call<List<Product>> pullProducts(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                     @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/clients")
    Call<List<Client>> pullClients(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                   @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/sales")
    Call<List<SaleHeader>> pullSales(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                     @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/sale_items")
    Call<List<SaleItem>> pullSaleItems(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                       @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    // Discussion de la boutique
    @GET("rest/v1/chat_messages")
    Call<List<ChatMessageRow>> pullChatMessages(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                                @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/chat_messages")
    Call<Void> insertChatMessage(@Header("Prefer") String prefer, @Body Map<String, Object> message);

    /** Retrait d'un message (deleted_at seul modifiable). */
    @Headers("Content-Type: application/json")
    @PATCH("rest/v1/chat_messages")
    Call<Void> patchChatMessage(@Query("id") String idFilter, @Body Map<String, Object> fields);

    /** Prénom et nom de membres de la boutique (expéditeurs des messages). */
    @GET("rest/v1/profiles")
    Call<List<Profile>> getProfiles(@Query("id") String idsFilter, @Query("select") String select);

    // Inventaire : sessions et comptages de la boutique (tous les membres)
    @GET("rest/v1/inventory_sessions")
    Call<List<InventorySessionRow>> pullInventorySessions(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                                          @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/inventory_counts")
    Call<List<InventoryCountRow>> pullInventoryCounts(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                                      @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    // Prix d'achat : la RLS ne renvoie rien à un vendeur (l'app ne les demande qu'aux admins)
    @GET("rest/v1/product_costs")
    Call<List<ProductCostRow>> pullProductCosts(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                                @Query("product_id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/sale_item_costs")
    Call<List<SaleItemCostRow>> pullSaleItemCosts(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                                  @Query("sale_item_id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/sale_returns")
    Call<List<SaleReturn>> pullSaleReturns(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                           @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/quotes")
    Call<List<Quote>> pullQuotes(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                 @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/quote_items")
    Call<List<QuoteItem>> pullQuoteItems(@Query("shop_id") String shopFilter, @Query("updated_at") String since,
                                         @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    @GET("rest/v1/audit_log?entity=eq.product")
    Call<List<AuditLogEntry>> pullProductAuditLog(@Query("shop_id") String shopFilter, @Query("created_at") String since,
                                                  @Query("id") String after, @Query("order") String order, @Query("limit") int limit);

    // ======================================================================
    // 4. SYNCHRONISATION ASCENDANTE (PUSH)
    // Le header Prefer est choisi par le SynchronizationManager :
    // - resolution=ignore-duplicates pour ce qui n'est jamais modifié après création
    //   (ventes, lignes, retours, mouvements de stock, journal) : un renvoi est sans effet ;
    // - resolution=merge-duplicates pour les clients (modifiables par tous les membres).
    // ======================================================================

    @Headers("Content-Type: application/json")
    @POST("rest/v1/clients")
    Call<Void> upsertClient(@Header("Prefer") String prefer, @Body Map<String, Object> client);

    // Produit : modification (PATCH) puis création si absent. Un upsert réécrirait id et
    // shop_id, que le rôle authenticated n'a pas le droit de modifier.
    @Headers("Content-Type: application/json")
    @PATCH("rest/v1/products")
    Call<List<Product>> patchProduct(@Header("Prefer") String prefer, @Query("id") String idFilter,
                                     @Body Map<String, Object> product);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/products")
    Call<Void> insertProduct(@Header("Prefer") String prefer, @Body Map<String, Object> product);

    // Inventaire : ouverture (admin), comptage (PATCH du dernier compte, sinon INSERT)
    @Headers("Content-Type: application/json")
    @POST("rest/v1/inventory_sessions")
    Call<Void> insertInventorySession(@Header("Prefer") String prefer, @Body Map<String, Object> session);

    @Headers("Content-Type: application/json")
    @PATCH("rest/v1/inventory_counts")
    Call<List<InventoryCountRow>> patchInventoryCount(@Header("Prefer") String prefer, @Query("session_id") String sessionFilter,
                                                      @Query("product_id") String productFilter, @Body Map<String, Object> count);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/inventory_counts")
    Call<Void> insertInventoryCount(@Header("Prefer") String prefer, @Body Map<String, Object> count);

    /** Admin : applique les écarts et clôt l'inventaire ({"p_session": "<uuid>"}) ; renvoie le nombre d'ajustements. */
    @POST("rest/v1/rpc/validate_inventory")
    Call<Integer> validateInventory(@Body JsonObject body);

    /** Admin : abandonne l'inventaire sans toucher au stock. */
    @POST("rest/v1/rpc/cancel_inventory")
    Call<Void> cancelInventory(@Body JsonObject body);

    // Prix d'achat : PATCH (cost_price seul modifiable), puis INSERT si la ligne n'existe pas
    @Headers("Content-Type: application/json")
    @PATCH("rest/v1/product_costs")
    Call<List<ProductCostRow>> patchProductCost(@Header("Prefer") String prefer, @Query("product_id") String idFilter,
                                                @Body Map<String, Object> cost);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/product_costs")
    Call<Void> insertProductCost(@Header("Prefer") String prefer, @Body Map<String, Object> cost);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/stock_movements")
    Call<Void> insertStockMovement(@Header("Prefer") String prefer, @Body Map<String, Object> movement);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/sales")
    Call<Void> insertSale(@Header("Prefer") String prefer, @Body Map<String, Object> sale);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/sale_items")
    Call<Void> insertSaleItem(@Header("Prefer") String prefer, @Body Map<String, Object> item);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/sale_returns")
    Call<Void> insertSaleReturn(@Header("Prefer") String prefer, @Body Map<String, Object> saleReturn);

    // Devis : upsert (le statut change) ; lignes : jamais modifiées après création
    @Headers("Content-Type: application/json")
    @POST("rest/v1/quotes")
    Call<Void> upsertQuote(@Header("Prefer") String prefer, @Body Map<String, Object> quote);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/quote_items")
    Call<Void> insertQuoteItem(@Header("Prefer") String prefer, @Body Map<String, Object> item);

    @Headers("Content-Type: application/json")
    @POST("rest/v1/audit_log")
    Call<Void> insertAuditLog(@Header("Prefer") String prefer, @Body Map<String, Object> entry);

    // ======================================================================
    // 5. DIVERS
    // ======================================================================

    @GET("rest/v1/shop_members")
    Call<List<ShopMember>> getShopMember(
            @Query("shop_id") String shopIdFilter,
            @Query("user_id") String userIdFilter,
            @Query("select") String select);
}