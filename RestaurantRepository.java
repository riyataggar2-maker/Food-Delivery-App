package com.fooddelivery.repository;

import com.fooddelivery.model.Restaurant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface RestaurantRepository extends JpaRepository<Restaurant, Long> {
    @Query("select r from Restaurant r where r.active = true and " +
           "(lower(r.name) like lower(concat('%', :q, '%')) or lower(r.cuisine) like lower(concat('%', :q, '%'))) " +
           "order by r.rating desc, r.name")
    List<Restaurant> search(@Param("q") String q);
}
