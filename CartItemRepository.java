package com.fooddelivery.repository;

import com.fooddelivery.model.CartItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CartItemRepository extends JpaRepository<CartItem, Long> {
    List<CartItem> findByUserIdOrderByIdAsc(Long userId);

    @Modifying
    @Query("delete from CartItem c where c.user.id = :uid")
    void deleteByUserId(@Param("uid") Long userId);

    @Modifying
    @Query("delete from CartItem c where c.foodItem.id = :fid")
    void deleteByFoodItemId(@Param("fid") Long foodItemId);
}
