using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using System.Security.Cryptography;
using System.Text;

var builder = WebApplication.CreateBuilder(args);
var connectionString = builder.Configuration.GetConnectionString("Marketplace")
    ?? "Server=localhost\\SQLEXPRESS;Database=MarketPlace;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true";

builder.Services.AddCors(options =>
{
    options.AddPolicy("MarketPlaceWeb", policy =>
        policy.WithOrigins("http://localhost:5173", "https://localhost:5173", "http://localhost:8081", "http://192.168.42.37:8081")
            .AllowAnyHeader()
            .AllowAnyMethod());
});
builder.Services.AddDbContext<MarketplaceDbContext>(options => options.UseSqlServer(connectionString));

var app = builder.Build();
var webRoot = Path.Combine(app.Environment.ContentRootPath, "wwwroot");
var uploadRoot = Path.Combine(webRoot, "uploads");
Directory.CreateDirectory(uploadRoot);

app.UseCors("MarketPlaceWeb");
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(webRoot),
    RequestPath = ""
});

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<MarketplaceDbContext>();
    db.Database.EnsureCreated();
    SchemaPatches.Apply(db);
    SeedData.EnsureSeeded(db);
}

app.MapGet("/api/health", () => Results.Ok(new
{
    status = "ready",
    database = "localhost\\SQLEXPRESS",
    authentication = "Windows"
}));

app.MapGet("/api/products", async (MarketplaceDbContext db, string? query, string? category) =>
{
    var products = db.Products.AsNoTracking().Where(product => product.IsActive);

    if (!string.IsNullOrWhiteSpace(query))
    {
        products = products.Where(product =>
            product.Name.Contains(query) ||
            product.Description.Contains(query) ||
            product.SellerName.Contains(query));
    }

    if (!string.IsNullOrWhiteSpace(category) && category != "All")
    {
        products = products.Where(product => product.Category == category);
    }

    return await products.OrderByDescending(product => product.CreatedAt).ToListAsync();
});

app.MapGet("/api/products/{id:int}", async (MarketplaceDbContext db, int id) =>
    await db.Products.AsNoTracking().FirstOrDefaultAsync(product => product.Id == id) is { } product
        ? Results.Ok(product)
        : Results.NotFound());

app.MapGet("/api/seller/products", async (MarketplaceDbContext db) =>
    await db.Products.AsNoTracking()
        .OrderByDescending(product => product.CreatedAt)
        .ToListAsync());

app.MapPost("/api/uploads/product-image", async (HttpRequest request, IWebHostEnvironment environment) =>
{
    if (!request.HasFormContentType)
    {
        return Results.BadRequest("Upload must be multipart form data.");
    }

    var form = await request.ReadFormAsync();
    var file = form.Files.GetFile("image");

    if (file is null || file.Length == 0)
    {
        return Results.BadRequest("Image file is required.");
    }

    if (file.Length > 5 * 1024 * 1024)
    {
        return Results.BadRequest("Image must be 5MB or smaller.");
    }

    var allowedTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        ["image/jpeg"] = ".jpg",
        ["image/png"] = ".png",
        ["image/webp"] = ".webp",
        ["image/gif"] = ".gif"
    };

    if (!allowedTypes.TryGetValue(file.ContentType, out var extension))
    {
        return Results.BadRequest("Only JPG, PNG, WebP, and GIF images are allowed.");
    }

    var uploadsPath = Path.Combine(environment.ContentRootPath, "wwwroot", "uploads");
    Directory.CreateDirectory(uploadsPath);

    var fileName = $"{Guid.NewGuid():N}{extension}";
    var filePath = Path.Combine(uploadsPath, fileName);

    await using var stream = File.Create(filePath);
    await file.CopyToAsync(stream);

    return Results.Created($"/uploads/{fileName}", new
    {
        imageUrl = $"/uploads/{fileName}",
        fileName,
        file.Length,
        file.ContentType
    });
});

app.MapPost("/api/products", async (MarketplaceDbContext db, ProductCreateRequest request) =>
{
    if (string.IsNullOrWhiteSpace(request.Name) || request.Price <= 0 || string.IsNullOrWhiteSpace(request.ImageUrl))
    {
        return Results.BadRequest("Product name, image, and a positive price are required.");
    }

    var product = new Product
    {
        Name = request.Name.Trim(),
        Category = request.Category.Trim(),
        Description = request.Description.Trim(),
        SellerName = request.SellerName.Trim(),
        Price = request.Price,
        OriginalPrice = request.OriginalPrice,
        Stock = request.Stock,
        ImageUrl = request.ImageUrl.Trim(),
        ShippingLabel = request.ShippingLabel.Trim(),
        Rating = 5,
        Sold = 0,
        IsActive = true,
        CreatedAt = DateTimeOffset.UtcNow
    };

    db.Products.Add(product);
    await db.SaveChangesAsync();
    return Results.Created($"/api/products/{product.Id}", product);
});

app.MapPut("/api/products/{id:int}", async (MarketplaceDbContext db, int id, ProductCreateRequest request) =>
{
    var product = await db.Products.FirstOrDefaultAsync(match => match.Id == id);
    if (product is null)
    {
        return Results.NotFound();
    }

    if (string.IsNullOrWhiteSpace(request.Name) || request.Price <= 0 || string.IsNullOrWhiteSpace(request.ImageUrl))
    {
        return Results.BadRequest("Product name, image, and a positive price are required.");
    }

    product.Name = request.Name.Trim();
    product.Category = request.Category.Trim();
    product.Description = request.Description.Trim();
    product.SellerName = request.SellerName.Trim();
    product.Price = request.Price;
    product.OriginalPrice = request.OriginalPrice;
    product.Stock = Math.Max(0, request.Stock);
    product.ImageUrl = request.ImageUrl.Trim();
    product.ShippingLabel = request.ShippingLabel.Trim();
    product.IsActive = true;

    await db.SaveChangesAsync();
    return Results.Ok(product);
});

app.MapPatch("/api/products/{id:int}/stock", async (MarketplaceDbContext db, int id, ProductStockUpdate request) =>
{
    var product = await db.Products.FirstOrDefaultAsync(match => match.Id == id);
    if (product is null)
    {
        return Results.NotFound();
    }

    product.Stock = Math.Max(0, request.Stock);
    await db.SaveChangesAsync();
    return Results.Ok(product);
});

app.MapPatch("/api/products/{id:int}/status", async (MarketplaceDbContext db, int id, ProductStatusUpdate request) =>
{
    var product = await db.Products.FirstOrDefaultAsync(match => match.Id == id);
    if (product is null)
    {
        return Results.NotFound();
    }

    product.IsActive = request.IsActive;
    await db.SaveChangesAsync();
    return Results.Ok(product);
});

app.MapDelete("/api/products/{id:int}", async (MarketplaceDbContext db, int id) =>
{
    var product = await db.Products.FirstOrDefaultAsync(match => match.Id == id);
    if (product is null)
    {
        return Results.NotFound();
    }

    product.IsActive = false;
    await db.SaveChangesAsync();
    return Results.NoContent();
});

app.MapGet("/api/categories", async (MarketplaceDbContext db) =>
    await db.Products.AsNoTracking()
        .Select(product => product.Category)
        .Distinct()
        .OrderBy(category => category)
        .ToListAsync());

app.MapGet("/api/vouchers", async (MarketplaceDbContext db) =>
    await db.Vouchers.AsNoTracking().Where(voucher => voucher.IsActive).ToListAsync());

app.MapPost("/api/auth/login", async (MarketplaceDbContext db, LoginRequest request) =>
{
    var email = request.Email.Trim().ToLowerInvariant();
    var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(match => match.Email == email);
    if (user is null || user.PasswordHash != Passwords.Hash(request.Password))
    {
        return Results.BadRequest("Invalid email or password.");
    }

    return Results.Ok(UserProfile.From(user));
});

app.MapPost("/api/auth/register", async (MarketplaceDbContext db, RegisterRequest request) =>
{
    var email = request.Email.Trim().ToLowerInvariant();
    if (string.IsNullOrWhiteSpace(request.Name) || string.IsNullOrWhiteSpace(email) || request.Password.Length < 6)
    {
        return Results.BadRequest("Name, email, and a password with at least 6 characters are required.");
    }

    if (await db.Users.AnyAsync(match => match.Email == email))
    {
        return Results.BadRequest("This email is already registered.");
    }

    var user = new UserAccount
    {
        Name = request.Name.Trim(),
        Email = email,
        Phone = request.Phone.Trim(),
        Address = request.Address.Trim(),
        PostalCode = request.PostalCode.Trim(),
        AvatarInitials = Initials.FromName(request.Name),
        PasswordHash = Passwords.Hash(request.Password),
        CreatedAt = DateTimeOffset.UtcNow
    };

    db.Users.Add(user);
    await db.SaveChangesAsync();
    return Results.Created($"/api/profile/{user.Id}", UserProfile.From(user));
});

app.MapGet("/api/profile/{userId:int}", async (MarketplaceDbContext db, int userId) =>
    await db.Users.AsNoTracking().FirstOrDefaultAsync(match => match.Id == userId) is { } user
        ? Results.Ok(UserProfile.From(user))
        : Results.NotFound());

app.MapPut("/api/profile/{userId:int}", async (MarketplaceDbContext db, int userId, ProfileUpdateRequest request) =>
{
    var user = await db.Users.FirstOrDefaultAsync(match => match.Id == userId);
    if (user is null)
    {
        return Results.NotFound();
    }

    if (string.IsNullOrWhiteSpace(request.Name) || string.IsNullOrWhiteSpace(request.Email))
    {
        return Results.BadRequest("Name and email are required.");
    }

    user.Name = request.Name.Trim();
    user.Email = request.Email.Trim().ToLowerInvariant();
    user.Phone = request.Phone.Trim();
    user.Address = request.Address.Trim();
    user.PostalCode = request.PostalCode.Trim();
    user.AvatarInitials = Initials.FromName(user.Name);

    await db.SaveChangesAsync();
    return Results.Ok(UserProfile.From(user));
});

app.MapGet("/api/cart/{userId:int}", async (MarketplaceDbContext db, int userId) =>
{
    var lines = await db.CartItems.AsNoTracking()
        .Include(line => line.Product)
        .Where(line => line.UserAccountId == userId && line.Product != null && line.Product.IsActive)
        .OrderByDescending(line => line.UpdatedAt)
        .Select(line => new CartLineResponse(line.Product!, line.Quantity))
        .ToListAsync();

    return Results.Ok(lines);
});

app.MapPut("/api/cart/{userId:int}", async (MarketplaceDbContext db, int userId, CartSaveRequest request) =>
{
    if (!await db.Users.AnyAsync(match => match.Id == userId))
    {
        return Results.NotFound("User was not found.");
    }

    var productIds = request.Items.Select(item => item.ProductId).Distinct().ToList();
    var products = await db.Products.Where(product => productIds.Contains(product.Id) && product.IsActive).ToListAsync();
    var existing = await db.CartItems.Where(line => line.UserAccountId == userId).ToListAsync();
    db.CartItems.RemoveRange(existing);

    foreach (var item in request.Items.Where(item => item.Quantity > 0))
    {
        var product = products.FirstOrDefault(match => match.Id == item.ProductId);
        if (product is null)
        {
            continue;
        }

        db.CartItems.Add(new CartItem
        {
            UserAccountId = userId,
            ProductId = product.Id,
            Quantity = Math.Min(item.Quantity, Math.Max(1, product.Stock)),
            UpdatedAt = DateTimeOffset.UtcNow
        });
    }

    await db.SaveChangesAsync();
    return Results.NoContent();
});

app.MapDelete("/api/cart/{userId:int}", async (MarketplaceDbContext db, int userId) =>
{
    var existing = await db.CartItems.Where(line => line.UserAccountId == userId).ToListAsync();
    db.CartItems.RemoveRange(existing);
    await db.SaveChangesAsync();
    return Results.NoContent();
});

app.MapGet("/api/chat", async (MarketplaceDbContext db) =>
    await db.ChatMessages.AsNoTracking().OrderBy(message => message.CreatedAt).ToListAsync());

app.MapPost("/api/chat", async (MarketplaceDbContext db, ChatCreateRequest request) =>
{
    var message = new ChatMessage
    {
        Sender = string.IsNullOrWhiteSpace(request.Sender) ? "Customer" : request.Sender.Trim(),
        Message = request.Message.Trim(),
        CreatedAt = DateTimeOffset.UtcNow
    };

    db.ChatMessages.Add(message);
    await db.SaveChangesAsync();
    return Results.Created("/api/chat", message);
});

app.MapPost("/api/orders", async (MarketplaceDbContext db, OrderCreateRequest request) =>
{
    if (request.Items.Count == 0)
    {
        return Results.BadRequest("Order requires at least one item.");
    }

    var productIds = request.Items.Select(item => item.ProductId).ToList();
    var products = await db.Products.Where(product => productIds.Contains(product.Id)).ToListAsync();

    if (products.Count != productIds.Count)
    {
        return Results.BadRequest("One or more products were not found.");
    }

    if (products.Any(product => request.Items.First(item => item.ProductId == product.Id).Quantity > product.Stock))
    {
        return Results.BadRequest("One or more products do not have enough stock.");
    }

    var subtotal = request.Items.Sum(item =>
    {
        var product = products.First(match => match.Id == item.ProductId);
        return product.Price * item.Quantity;
    });
    var voucher = string.IsNullOrWhiteSpace(request.VoucherCode)
        ? null
        : await db.Vouchers.AsNoTracking()
            .FirstOrDefaultAsync(match => match.Code == request.VoucherCode && match.IsActive && subtotal >= match.MinimumSpend);
    var discount = voucher?.DiscountAmount ?? 0;
    var shippingFee = request.ShippingMethod == "Express" ? 4.90m : request.ShippingMethod == "Pickup" ? 0 : 1.90m;

    var order = new Order
    {
        BuyerName = request.BuyerName.Trim(),
        Phone = request.Phone.Trim(),
        Email = request.Email.Trim(),
        Address = $"{request.Address.Trim()}, {request.PostalCode.Trim()}",
        PaymentMethod = request.PaymentMethod.Trim(),
        ShippingMethod = request.ShippingMethod.Trim(),
        VoucherCode = voucher?.Code,
        Discount = discount,
        ShippingFee = shippingFee,
        Status = request.PaymentMethod == "Cash on Delivery" ? "To Ship" : "Paid",
        PaymentStatus = request.PaymentMethod == "Cash on Delivery" ? "Pay on delivery" : "Paid",
        TrackingNumber = $"MP{DateTimeOffset.UtcNow:yyMMdd}{Random.Shared.Next(100000, 999999)}",
        CreatedAt = DateTimeOffset.UtcNow,
        Items = request.Items.Select(item =>
        {
            var product = products.First(match => match.Id == item.ProductId);
            product.Stock = Math.Max(0, product.Stock - item.Quantity);
            product.Sold += item.Quantity;
            return new OrderItem
            {
                ProductId = product.Id,
                ProductName = product.Name,
                Quantity = item.Quantity,
                UnitPrice = product.Price
            };
        }).ToList()
    };

    order.Total = Math.Max(0, subtotal + shippingFee - discount);
    db.Orders.Add(order);
    await db.SaveChangesAsync();
    return Results.Created($"/api/orders/{order.Id}", order);
});

app.MapGet("/api/orders", async (MarketplaceDbContext db) =>
    await db.Orders.AsNoTracking()
        .Include(order => order.Items)
        .OrderByDescending(order => order.CreatedAt)
        .ToListAsync());

app.MapPatch("/api/orders/{id:int}/status", async (MarketplaceDbContext db, int id, OrderStatusUpdate request) =>
{
    var order = await db.Orders.FirstOrDefaultAsync(match => match.Id == id);
    if (order is null)
    {
        return Results.NotFound();
    }

    order.Status = request.Status.Trim();
    if (order.Status == "Delivered")
    {
        order.PaymentStatus = "Paid";
    }

    await db.SaveChangesAsync();
    return Results.Ok(order);
});

app.MapGet("/api/reviews", async (MarketplaceDbContext db, int? productId) =>
{
    var reviews = db.Reviews.AsNoTracking();
    if (productId is not null)
    {
        reviews = reviews.Where(review => review.ProductId == productId);
    }

    return await reviews.OrderByDescending(review => review.CreatedAt).ToListAsync();
});

app.MapPost("/api/reviews", async (MarketplaceDbContext db, ReviewCreateRequest request) =>
{
    var product = await db.Products.FirstOrDefaultAsync(match => match.Id == request.ProductId);
    if (product is null)
    {
        return Results.BadRequest("Product was not found.");
    }

    if (request.Rating < 1 || request.Rating > 5)
    {
        return Results.BadRequest("Rating must be between 1 and 5.");
    }

    var review = new ProductReview
    {
        ProductId = product.Id,
        ProductName = product.Name,
        BuyerName = string.IsNullOrWhiteSpace(request.BuyerName) ? "Customer" : request.BuyerName.Trim(),
        Rating = request.Rating,
        Comment = request.Comment.Trim(),
        CreatedAt = DateTimeOffset.UtcNow
    };

    db.Reviews.Add(review);
    await db.SaveChangesAsync();

    var productReviews = await db.Reviews.Where(match => match.ProductId == product.Id).ToListAsync();
    product.Rating = Math.Round(productReviews.Average(match => match.Rating), 1);
    await db.SaveChangesAsync();

    return Results.Created("/api/reviews", review);
});

app.MapGet("/api/returns", async (MarketplaceDbContext db) =>
    await db.ReturnRequests.AsNoTracking().OrderByDescending(request => request.CreatedAt).ToListAsync());

app.MapPost("/api/returns", async (MarketplaceDbContext db, ReturnCreateRequest request) =>
{
    var order = await db.Orders.Include(match => match.Items).FirstOrDefaultAsync(match => match.Id == request.OrderId);
    if (order is null)
    {
        return Results.BadRequest("Order was not found.");
    }

    var returnRequest = new ReturnRequest
    {
        OrderId = order.Id,
        BuyerName = order.BuyerName,
        Reason = request.Reason.Trim(),
        Status = "Requested",
        CreatedAt = DateTimeOffset.UtcNow
    };

    order.Status = "Return Requested";
    db.ReturnRequests.Add(returnRequest);
    await db.SaveChangesAsync();
    return Results.Created("/api/returns", returnRequest);
});

app.MapPatch("/api/returns/{id:int}/status", async (MarketplaceDbContext db, int id, ReturnStatusUpdate request) =>
{
    var returnRequest = await db.ReturnRequests.FirstOrDefaultAsync(match => match.Id == id);
    if (returnRequest is null)
    {
        return Results.NotFound();
    }

    returnRequest.Status = request.Status.Trim();

    var order = await db.Orders.FirstOrDefaultAsync(match => match.Id == returnRequest.OrderId);
    if (order is not null)
    {
        order.Status = request.Status == "Approved" ? "Return Approved" : request.Status == "Rejected" ? "Delivered" : order.Status;
    }

    await db.SaveChangesAsync();
    return Results.Ok(returnRequest);
});

app.MapGet("/api/seller/summary", async (MarketplaceDbContext db) =>
{
    var products = await db.Products.AsNoTracking().ToListAsync();
    var orders = await db.Orders.AsNoTracking().Include(order => order.Items).ToListAsync();

    return Results.Ok(new
    {
        productCount = products.Count,
        activeListings = products.Count(product => product.IsActive),
        totalSold = products.Sum(product => product.Sold),
        revenue = orders.Sum(order => order.Total),
        pendingShipments = orders.Count(order => order.Status == "To Ship"),
        lowStock = products.Count(product => product.Stock <= 10)
    });
});

app.Run();

public class MarketplaceDbContext(DbContextOptions<MarketplaceDbContext> options) : DbContext(options)
{
    public DbSet<Product> Products => Set<Product>();
    public DbSet<Voucher> Vouchers => Set<Voucher>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<ProductReview> Reviews => Set<ProductReview>();
    public DbSet<ReturnRequest> ReturnRequests => Set<ReturnRequest>();
    public DbSet<UserAccount> Users => Set<UserAccount>();
    public DbSet<CartItem> CartItems => Set<CartItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Product>().Property(product => product.Price).HasPrecision(18, 2);
        modelBuilder.Entity<Product>().Property(product => product.OriginalPrice).HasPrecision(18, 2);
        modelBuilder.Entity<Voucher>().Property(voucher => voucher.MinimumSpend).HasPrecision(18, 2);
        modelBuilder.Entity<Voucher>().Property(voucher => voucher.DiscountAmount).HasPrecision(18, 2);
        modelBuilder.Entity<Order>().Property(order => order.Total).HasPrecision(18, 2);
        modelBuilder.Entity<Order>().Property(order => order.Discount).HasPrecision(18, 2);
        modelBuilder.Entity<Order>().Property(order => order.ShippingFee).HasPrecision(18, 2);
        modelBuilder.Entity<OrderItem>().Property(item => item.UnitPrice).HasPrecision(18, 2);
        modelBuilder.Entity<UserAccount>().HasIndex(user => user.Email).IsUnique();
        modelBuilder.Entity<CartItem>().HasIndex(item => new { item.UserAccountId, item.ProductId }).IsUnique();
        modelBuilder.Entity<CartItem>().HasOne(item => item.Product).WithMany().HasForeignKey(item => item.ProductId);
    }
}

public class Product
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public required string Category { get; set; }
    public required string Description { get; set; }
    public required string SellerName { get; set; }
    public decimal Price { get; set; }
    public decimal? OriginalPrice { get; set; }
    public int Stock { get; set; }
    public required string ImageUrl { get; set; }
    public required string ShippingLabel { get; set; }
    public double Rating { get; set; }
    public int Sold { get; set; }
    public bool IsActive { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class Voucher
{
    public int Id { get; set; }
    public required string Code { get; set; }
    public required string Title { get; set; }
    public required string Description { get; set; }
    public decimal MinimumSpend { get; set; }
    public decimal DiscountAmount { get; set; }
    public bool IsActive { get; set; }
}

public class ChatMessage
{
    public int Id { get; set; }
    public required string Sender { get; set; }
    public required string Message { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class Order
{
    public int Id { get; set; }
    public required string BuyerName { get; set; }
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
    public required string Address { get; set; }
    public required string PaymentMethod { get; set; }
    public string ShippingMethod { get; set; } = "Standard";
    public string? VoucherCode { get; set; }
    public decimal Discount { get; set; }
    public decimal ShippingFee { get; set; }
    public required string Status { get; set; }
    public string PaymentStatus { get; set; } = "Pending";
    public string TrackingNumber { get; set; } = "";
    public decimal Total { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public List<OrderItem> Items { get; set; } = [];
}

public class OrderItem
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public int ProductId { get; set; }
    public required string ProductName { get; set; }
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
}

public class ProductReview
{
    public int Id { get; set; }
    public int ProductId { get; set; }
    public required string ProductName { get; set; }
    public required string BuyerName { get; set; }
    public int Rating { get; set; }
    public required string Comment { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class ReturnRequest
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public required string BuyerName { get; set; }
    public required string Reason { get; set; }
    public required string Status { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class UserAccount
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public required string Email { get; set; }
    public string Phone { get; set; } = "";
    public string Address { get; set; } = "";
    public string PostalCode { get; set; } = "";
    public string AvatarInitials { get; set; } = "MP";
    public required string PasswordHash { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class CartItem
{
    public int Id { get; set; }
    public int UserAccountId { get; set; }
    public int ProductId { get; set; }
    public Product? Product { get; set; }
    public int Quantity { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public record ProductCreateRequest(
    string Name,
    string Category,
    string Description,
    string SellerName,
    decimal Price,
    decimal? OriginalPrice,
    int Stock,
    string ImageUrl,
    string ShippingLabel);

public record ProductStockUpdate(int Stock);

public record ProductStatusUpdate(bool IsActive);

public record OrderCreateRequest(
    string BuyerName,
    string Phone,
    string Email,
    string Address,
    string PostalCode,
    string ShippingMethod,
    string PaymentMethod,
    string? VoucherCode,
    List<OrderItemCreateRequest> Items);

public record OrderItemCreateRequest(int ProductId, int Quantity);

public record ChatCreateRequest(string Sender, string Message);

public record OrderStatusUpdate(string Status);

public record ReviewCreateRequest(int ProductId, string BuyerName, int Rating, string Comment);

public record ReturnCreateRequest(int OrderId, string Reason);

public record ReturnStatusUpdate(string Status);

public record LoginRequest(string Email, string Password);

public record RegisterRequest(string Name, string Email, string Password, string Phone, string Address, string PostalCode);

public record ProfileUpdateRequest(string Name, string Email, string Phone, string Address, string PostalCode);

public record CartSaveRequest(List<CartSaveItem> Items);

public record CartSaveItem(int ProductId, int Quantity);

public record CartLineResponse(Product Product, int Quantity);

public record UserProfile(int Id, string Name, string Email, string Phone, string Address, string PostalCode, string AvatarInitials)
{
    public static UserProfile From(UserAccount user) =>
        new(user.Id, user.Name, user.Email, user.Phone, user.Address, user.PostalCode, user.AvatarInitials);
}

public static class Passwords
{
    public static string Hash(string password)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(password));
        return Convert.ToHexString(bytes);
    }
}

public static class Initials
{
    public static string FromName(string name)
    {
        var parts = name.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return string.Concat(parts.Take(2).Select(part => char.ToUpperInvariant(part[0]))).PadRight(2, 'M')[..2];
    }
}

public static class SchemaPatches
{
    public static void Apply(MarketplaceDbContext db)
    {
        db.Database.ExecuteSqlRaw("""
            IF COL_LENGTH('Orders', 'Phone') IS NULL ALTER TABLE Orders ADD Phone nvarchar(max) NOT NULL CONSTRAINT DF_Orders_Phone DEFAULT '';
            IF COL_LENGTH('Orders', 'Email') IS NULL ALTER TABLE Orders ADD Email nvarchar(max) NOT NULL CONSTRAINT DF_Orders_Email DEFAULT '';
            IF COL_LENGTH('Orders', 'ShippingMethod') IS NULL ALTER TABLE Orders ADD ShippingMethod nvarchar(max) NOT NULL CONSTRAINT DF_Orders_ShippingMethod DEFAULT 'Standard';
            IF COL_LENGTH('Orders', 'VoucherCode') IS NULL ALTER TABLE Orders ADD VoucherCode nvarchar(max) NULL;
            IF COL_LENGTH('Orders', 'Discount') IS NULL ALTER TABLE Orders ADD Discount decimal(18,2) NOT NULL CONSTRAINT DF_Orders_Discount DEFAULT 0;
            IF COL_LENGTH('Orders', 'ShippingFee') IS NULL ALTER TABLE Orders ADD ShippingFee decimal(18,2) NOT NULL CONSTRAINT DF_Orders_ShippingFee DEFAULT 0;
            IF COL_LENGTH('Orders', 'PaymentStatus') IS NULL ALTER TABLE Orders ADD PaymentStatus nvarchar(max) NOT NULL CONSTRAINT DF_Orders_PaymentStatus DEFAULT 'Pending';
            IF COL_LENGTH('Orders', 'TrackingNumber') IS NULL ALTER TABLE Orders ADD TrackingNumber nvarchar(max) NOT NULL CONSTRAINT DF_Orders_TrackingNumber DEFAULT '';
            IF OBJECT_ID('Reviews', 'U') IS NULL
            BEGIN
                CREATE TABLE Reviews (
                    Id int NOT NULL IDENTITY CONSTRAINT PK_Reviews PRIMARY KEY,
                    ProductId int NOT NULL,
                    ProductName nvarchar(max) NOT NULL,
                    BuyerName nvarchar(max) NOT NULL,
                    Rating int NOT NULL,
                    Comment nvarchar(max) NOT NULL,
                    CreatedAt datetimeoffset NOT NULL
                );
            END;
            IF OBJECT_ID('ReturnRequests', 'U') IS NULL
            BEGIN
                CREATE TABLE ReturnRequests (
                    Id int NOT NULL IDENTITY CONSTRAINT PK_ReturnRequests PRIMARY KEY,
                    OrderId int NOT NULL,
                    BuyerName nvarchar(max) NOT NULL,
                    Reason nvarchar(max) NOT NULL,
                    Status nvarchar(max) NOT NULL,
                    CreatedAt datetimeoffset NOT NULL
                );
            END;
            IF OBJECT_ID('Users', 'U') IS NULL
            BEGIN
                CREATE TABLE Users (
                    Id int NOT NULL IDENTITY CONSTRAINT PK_Users PRIMARY KEY,
                    Name nvarchar(max) NOT NULL,
                    Email nvarchar(450) NOT NULL,
                    Phone nvarchar(max) NOT NULL,
                    Address nvarchar(max) NOT NULL,
                    PostalCode nvarchar(max) NOT NULL,
                    AvatarInitials nvarchar(max) NOT NULL,
                    PasswordHash nvarchar(max) NOT NULL,
                    CreatedAt datetimeoffset NOT NULL
                );
                CREATE UNIQUE INDEX IX_Users_Email ON Users (Email);
            END;
            IF OBJECT_ID('CartItems', 'U') IS NULL
            BEGIN
                CREATE TABLE CartItems (
                    Id int NOT NULL IDENTITY CONSTRAINT PK_CartItems PRIMARY KEY,
                    UserAccountId int NOT NULL,
                    ProductId int NOT NULL,
                    Quantity int NOT NULL,
                    UpdatedAt datetimeoffset NOT NULL
                );
                CREATE UNIQUE INDEX IX_CartItems_UserAccountId_ProductId ON CartItems (UserAccountId, ProductId);
            END;
            """);
    }
}

public static class SeedData
{
    public static void EnsureSeeded(MarketplaceDbContext db)
    {
        if (!db.Products.Any())
        {
            db.Products.AddRange(
                new Product
                {
                    Name = "Wireless Noise Cancelling Earbuds",
                    Category = "Electronics",
                    Description = "Low latency earbuds with active noise cancelling, clear calls, and fast charging.",
                    SellerName = "TechHub SG",
                    Price = 39.90m,
                    OriginalPrice = 79.90m,
                    Stock = 85,
                    ImageUrl = "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=900&q=80",
                    ShippingLabel = "Free shipping",
                    Rating = 4.8,
                    Sold = 1240,
                    IsActive = true,
                    CreatedAt = DateTimeOffset.UtcNow.AddDays(-8)
                },
                new Product
                {
                    Name = "Korean Oversized Cotton Tee",
                    Category = "Fashion",
                    Description = "Soft heavyweight cotton tee with relaxed streetwear fit and easy daily styling.",
                    SellerName = "Everyday Fits",
                    Price = 14.50m,
                    OriginalPrice = 24.90m,
                    Stock = 230,
                    ImageUrl = "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80",
                    ShippingLabel = "Ships in 24h",
                    Rating = 4.7,
                    Sold = 980,
                    IsActive = true,
                    CreatedAt = DateTimeOffset.UtcNow.AddDays(-4)
                },
                new Product
                {
                    Name = "Smart LED Desk Lamp",
                    Category = "Home",
                    Description = "Dimmable LED lamp with touch controls, warm/cool modes, and phone stand.",
                    SellerName = "BrightNest",
                    Price = 22.80m,
                    OriginalPrice = 35.00m,
                    Stock = 42,
                    ImageUrl = "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80",
                    ShippingLabel = "Local seller",
                    Rating = 4.9,
                    Sold = 512,
                    IsActive = true,
                    CreatedAt = DateTimeOffset.UtcNow.AddDays(-2)
                },
                new Product
                {
                    Name = "Hydrating Skincare Starter Kit",
                    Category = "Beauty",
                    Description = "Gentle cleanser, toner, serum, and moisturizer set for daily hydration.",
                    SellerName = "GlowMarket",
                    Price = 29.00m,
                    OriginalPrice = 45.00m,
                    Stock = 64,
                    ImageUrl = "https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=900&q=80",
                    ShippingLabel = "Voucher eligible",
                    Rating = 4.6,
                    Sold = 760,
                    IsActive = true,
                    CreatedAt = DateTimeOffset.UtcNow.AddDays(-1)
                });
        }

        if (!db.Vouchers.Any())
        {
            db.Vouchers.AddRange(
                new Voucher { Code = "FREESHIP", Title = "Free Shipping", Description = "No shipping fee on eligible items", MinimumSpend = 10, DiscountAmount = 3, IsActive = true },
                new Voucher { Code = "MEGA7", Title = "Mega Sale", Description = "$7 off orders above $60", MinimumSpend = 60, DiscountAmount = 7, IsActive = true },
                new Voucher { Code = "NEWUSER", Title = "New User Deal", Description = "$5 off first checkout", MinimumSpend = 25, DiscountAmount = 5, IsActive = true });
        }

        if (!db.ChatMessages.Any())
        {
            db.ChatMessages.AddRange(
                new ChatMessage { Sender = "Customer", Message = "Hi, is this available for same-day delivery?", CreatedAt = DateTimeOffset.UtcNow.AddMinutes(-15) },
                new ChatMessage { Sender = "Seller", Message = "Yes, orders before 2pm can ship today.", CreatedAt = DateTimeOffset.UtcNow.AddMinutes(-12) });
        }

        if (!db.Users.Any())
        {
            db.Users.Add(new UserAccount
            {
                Name = "Tian Sheng",
                Email = "buyer@example.com",
                Phone = "+65 9000 0000",
                Address = "1 Marketplace Avenue",
                PostalCode = "018956",
                AvatarInitials = "TS",
                PasswordHash = Passwords.Hash("password123"),
                CreatedAt = DateTimeOffset.UtcNow
            });
        }

        db.SaveChanges();
    }
}
