package com.shadowtools.free.features.sandbox.component;

import com.shadowtools.free.features.ecommerce.address.models.Address;
import com.shadowtools.free.features.ecommerce.banner.models.EcommerceBanner;
import com.shadowtools.free.features.ecommerce.cart.models.Cart;
import com.shadowtools.free.features.ecommerce.cart.models.CartItem;
import com.shadowtools.free.features.ecommerce.catalog.models.Brand;
import com.shadowtools.free.features.ecommerce.catalog.models.Category;
import com.shadowtools.free.features.ecommerce.catalog.models.Product;
import com.shadowtools.free.features.ecommerce.coupon.models.Coupon;
import com.shadowtools.free.features.ecommerce.order.models.Order;
import com.shadowtools.free.features.ecommerce.order.models.OrderItem;
import com.shadowtools.free.features.ecommerce.payment.models.Payment;
import com.shadowtools.free.features.ecommerce.review.models.EcommerceReview;
import com.shadowtools.free.features.ecommerce.wishlist.models.Wishlist;
import com.shadowtools.free.features.movie.banner.models.MovieBanner;
import com.shadowtools.free.features.movie.countries.models.Country;
import com.shadowtools.free.features.movie.feedback.models.Comment;
import com.shadowtools.free.features.movie.feedback.models.MovieReview;
import com.shadowtools.free.features.movie.feedback.models.Rating;
import com.shadowtools.free.features.movie.genres.models.Genre;
import com.shadowtools.free.features.movie.movies.models.Movie;
import com.shadowtools.free.features.movie.people.models.Actor;
import com.shadowtools.free.features.movie.people.models.Director;
import com.shadowtools.free.features.movie.watch.models.Favorite;
import com.shadowtools.free.features.movie.watch.models.History;
import com.shadowtools.free.features.movie.watch.models.Watchlist;
import com.shadowtools.free.features.roles.models.Role;
import com.shadowtools.free.features.sandbox.specification.ResourceSchema;
import com.shadowtools.free.features.users.models.User;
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
