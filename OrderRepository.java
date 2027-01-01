package com.fooddelivery.repository;

import com.fooddelivery.model.FoodOrder;
import com.fooddelivery.model.OrderStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface OrderRepository extends JpaRepository<FoodOrder, Long> {

    List<FoodOrder> findAllByOrderByCreatedAtDesc();
    List<FoodOrder> findByStatusOrderByCreatedAtDesc(OrderStatus status);
    List<FoodOrder> findByCustomerIdOrderByCreatedAtDesc(Long customerId);
    List<FoodOrder> findByDeliveryPersonIdOrderByCreatedAtDesc(Long deliveryPersonId);
    long countByStatus(OrderStatus status);

    /** Revenue = sum of totals of delivered orders. */
    @Query("select coalesce(sum(o.total), 0) from FoodOrder o " +
           "where o.status = com.fooddelivery.model.OrderStatus.DELIVERED")
    BigDecimal totalRevenue();

    @Query("select cast(o.createdAt as date), count(o), coalesce(sum(o.total), 0) from FoodOrder o " +
           "where o.status = com.fooddelivery.model.OrderStatus.DELIVERED and o.createdAt between :from and :to " +
           "group by cast(o.createdAt as date) order by cast(o.createdAt as date)")
    List<Object[]> dailySales(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** foodItemId -> total quantity ordered (cancelled orders excluded). Used for "popular" recommendations. */
    @Query("select i.foodItemId, sum(i.quantity) from OrderItem i " +
           "where i.foodItemId is not null and i.order.status <> com.fooddelivery.model.OrderStatus.CANCELLED " +
           "group by i.foodItemId")
    List<Object[]> popularity();

    @Query("select o.restaurant.name, count(o), coalesce(sum(o.total), 0) from FoodOrder o " +
           "where o.status = com.fooddelivery.model.OrderStatus.DELIVERED and o.createdAt between :from and :to " +
           "group by o.restaurant.name order by sum(o.total) desc")
    List<Object[]> salesByRestaurant(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("select i.itemName, sum(i.quantity), sum(i.price * i.quantity) from OrderItem i " +
           "where i.order.status = com.fooddelivery.model.OrderStatus.DELIVERED " +
           "and i.order.createdAt between :from and :to " +
           "group by i.itemName order by sum(i.quantity) desc")
    List<Object[]> topItems(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to, Pageable pageable);
}
