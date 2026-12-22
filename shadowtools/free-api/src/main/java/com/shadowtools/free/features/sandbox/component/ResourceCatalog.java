package com.shadowtools.free.features.sandbox.component;

import com.shadowtools.free.features.ecommerce.models.Address;
import com.shadowtools.free.features.ecommerce.models.EcommerceBanner;
import com.shadowtools.free.features.ecommerce.models.Cart;
import com.shadowtools.free.features.ecommerce.models.CartItem;
import com.shadowtools.free.features.ecommerce.models.Brand;
import com.shadowtools.free.features.ecommerce.models.Category;
import com.shadowtools.free.features.ecommerce.models.Product;
import com.shadowtools.free.features.ecommerce.models.Coupon;
import com.shadowtools.free.features.ecommerce.models.Order;
import com.shadowtools.free.features.ecommerce.models.OrderItem;
import com.shadowtools.free.features.ecommerce.models.Payment;
import com.shadowtools.free.features.ecommerce.models.EcommerceReview;
import com.shadowtools.free.features.ecommerce.models.Wishlist;
import com.shadowtools.free.features.movie.models.MovieBanner;
import com.shadowtools.free.features.movie.models.Country;
import com.shadowtools.free.features.movie.models.Comment;
import com.shadowtools.free.features.movie.models.MovieReview;
import com.shadowtools.free.features.movie.models.Rating;
import com.shadowtools.free.features.movie.models.Genre;
import com.shadowtools.free.features.movie.models.Movie;
import com.shadowtools.free.features.movie.models.Actor;
import com.shadowtools.free.features.movie.models.Director;
import com.shadowtools.free.features.movie.models.Favorite;
import com.shadowtools.free.features.movie.models.History;
import com.shadowtools.free.features.movie.models.Watchlist;
import com.shadowtools.free.features.auth.models.Role;
import com.shadowtools.free.features.sandbox.specification.ResourceSchema;
import com.shadowtools.free.features.auth.models.User;
import com.shadowtools.free.shared.domain.BaseEntity;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Registers schemas for the sandbox resource models. */
@Component
public class ResourceCatalog {
    private final Map<String, ResourceSchema> schemas =
            List.<Class<? extends BaseEntity>>of(
                            User.class,
                            Role.class,
                            Category.class,
                            Brand.class,
                            Product.class,
                            Cart.class,
                            CartItem.class,
                            Order.class,
                            OrderItem.class,
                            Wishlist.class,
                            EcommerceReview.class,
                            Payment.class,
                            Address.class,
                            Coupon.class,
                            EcommerceBanner.class,
                            Movie.class,
                            Genre.class,
                            Country.class,
                            Actor.class,
                            Director.class,
                            Watchlist.class,
                            Favorite.class,
                            History.class,
                            Rating.class,
                            MovieReview.class,
                            Comment.class,
                            MovieBanner.class)
                    .stream()
                    .map(ResourceSchema::new)
                    .collect(
                            Collectors.toUnmodifiableMap(
                                    ResourceSchema::getPath, Function.identity()));

    public ResourceSchema get(String path) {
        return schemas.get(path);
    }
}
