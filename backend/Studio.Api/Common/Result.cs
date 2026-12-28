namespace Studio.Api.Common;

public readonly struct Result<T, E>
{
    readonly T? _value;
    readonly E? _error;

    Result(T value)
    {
        _value = value;
        _error = default;
        IsOk = true;
    }

    Result(E error)
    {
        _value = default;
        _error = error;
        IsOk = false;
    }

    public bool IsOk { get; }

    public void Switch(Action<T> ok, Action<E> err)
    {
        if (IsOk) ok(_value!);
        else err(_error!);
    }

    public TOut Match<TOut>(Func<T, TOut> ok, Func<E, TOut> err) => IsOk ? ok(_value!) : err(_error!);

    public static implicit operator Result<T, E>(Ok<T> ok) => new(ok.Value);

    public static implicit operator Result<T, E>(Err<E> err) => new(err.Error);
}

public readonly record struct Ok<T>(T Value);

public readonly record struct Err<E>(E Error);

public readonly record struct Done;

public static class Result
{
    public static Ok<T> Ok<T>(T value) => new(value);

    public static Ok<Done> Ok() => new(new Done());

    public static Err<E> Err<E>(E error) => new(error);
}
