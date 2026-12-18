package vn.trovui.config;

import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.*;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.context.*;
import org.springframework.security.web.csrf.*;
import org.springframework.web.cors.*;
import vn.trovui.service.MobileTokenService;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder(12);
  }

  @Bean
  UserDetailsService userDetails(JdbcTemplate db) {
    return email ->
      db
        .query(
          "SELECT email,password_hash,role FROM users WHERE email=? AND account_status='active'",
          (rs, n) ->
            User.withUsername(rs.getString("email"))
              .password(rs.getString("password_hash"))
              .roles(rs.getString("role").toUpperCase(Locale.ROOT))
              .build(),
          email.toLowerCase(Locale.ROOT)
        )
        .stream()
        .findFirst()
        .orElseThrow(() -> new UsernameNotFoundException("User not found"));
  }

  @Bean
  AuthenticationManager authenticationManager(UserDetailsService users, PasswordEncoder encoder) {
    var provider = new org.springframework.security.authentication.dao.DaoAuthenticationProvider(
      users
    );
    provider.setPasswordEncoder(encoder);
    return new ProviderManager(provider);
  }

  @Bean
  SecurityContextRepository contextRepository() {
    return new HttpSessionSecurityContextRepository();
  }

  @Bean
  SecurityFilterChain security(
    HttpSecurity http,
    SecurityContextRepository contexts,
    MobileTokenService mobileTokens,
    @Value("${app.cors-origins}") String origins,
    @Value("${server.servlet.session.cookie.same-site:lax}") String cookieSameSite,
    @Value("${server.servlet.session.cookie.secure:false}") boolean cookieSecure
  ) throws Exception {
    var cors = new CorsConfiguration();
    cors.setAllowedOrigins(Arrays.asList(origins.split(",")));
    cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
    cors.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN", "Authorization"));
    cors.setAllowCredentials(true);
    var source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", cors);
    var csrfRepository = CookieCsrfTokenRepository.withHttpOnlyFalse();
    csrfRepository.setCookiePath("/");
    csrfRepository.setCookieCustomizer(cookie ->
      cookie.sameSite(cookieSameSite).secure(cookieSecure)
    );
    return http
      .cors(c -> c.configurationSource(source))
      .csrf(c ->
        c
          .csrfTokenRepository(csrfRepository)
          .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler())
          .ignoringRequestMatchers(
            new org.springframework.security.web.util.matcher.AntPathRequestMatcher(
              "/api/auth/mobile/login", "POST"
            ),
            request -> {
              String authorization = request.getHeader("Authorization");
              return authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7);
            }
          )
      )
      .securityContext(c -> c.securityContextRepository(contexts))
      .addFilterBefore(new MobileBearerTokenFilter(mobileTokens), UsernamePasswordAuthenticationFilter.class)
      .authorizeHttpRequests(a ->
        a
          .requestMatchers(
            "/api/health", "/api/auth/csrf", "/api/auth/login", "/api/auth/mobile/login", "/api/auth/register",
            "/api/auth/password/forgot", "/api/auth/password/reset", "/api/auth/password/verify"
          )
          .permitAll()
          .requestMatchers("/api/admin/**")
          .hasRole("ADMIN")
          .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/rooms/*/images/*")
          .permitAll()
          .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/rooms", "/api/rooms/{id}")
          .permitAll()
          .anyRequest()
          .authenticated()
      )
      .exceptionHandling(e ->
        e
          .authenticationEntryPoint((req, res, err) -> {
            res.setStatus(401);
            res.setContentType("application/json;charset=UTF-8");
            res.getWriter().write("{\"message\":\"Vui lòng đăng nhập.\",\"status\":401}");
          })
          .accessDeniedHandler((req, res, err) -> {
            res.setStatus(403);
            res.setContentType("application/json;charset=UTF-8");
            res
              .getWriter()
              .write("{\"message\":\"Không có quyền hoặc mã CSRF không hợp lệ.\",\"status\":403}");
          })
      )
      .logout(l ->
        l
          .logoutUrl("/api/auth/logout")
          .deleteCookies("TROVUI_SESSION")
          .logoutSuccessHandler((req, res, a) -> res.setStatus(204))
      )
      .headers(h ->
        h.contentSecurityPolicy(c ->
          c.policyDirectives("default-src 'none'; frame-ancestors 'none'")
        )
      )
      .build();
  }
}
