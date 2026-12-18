package vn.trovui.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import vn.trovui.service.MobileTokenService;

public class MobileBearerTokenFilter extends OncePerRequestFilter {

  private final MobileTokenService tokens;

  public MobileBearerTokenFilter(MobileTokenService tokens) {
    this.tokens = tokens;
  }

  @Override
  protected void doFilterInternal(
    HttpServletRequest request,
    HttpServletResponse response,
    FilterChain chain
  ) throws ServletException, IOException {
    String header = request.getHeader("Authorization");
    if (
      header != null && header.regionMatches(true, 0, "Bearer ", 0, 7) &&
      SecurityContextHolder.getContext().getAuthentication() == null
    ) {
      var authentication = tokens.authenticate(header.substring(7).trim());
      if (authentication != null) {
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
      }
    }
    chain.doFilter(request, response);
  }
}
