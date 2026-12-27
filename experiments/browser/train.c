/*
 * A small, dependency-free ZS-N2N trainer for the in-article browser demonstration.
 * HWC storage. The two views and the full image share every parameter.
 * Compile with build.py. The study itself uses the full PyTorch model.
 */
typedef unsigned int uint;
typedef float V __attribute__((vector_size(16)));
#define PUBLIC(name) __attribute__((export_name(name)))
enum { S=96, H=16, SQ=S*S, C1=27*H, B1=C1, C2=B1+H,
       B2=C2+9*H*H, C3=B2+H, B3=C3+3*H, P=B3+3 };
static float w[P], dw[P], first[P], second[P];
static float b1power, b2power, terms[2];
typedef struct {
    float x[3*SQ], a[H*SQ], b[H*SQ], z[3*SQ], dz[3*SQ];
} Frame;
static Frame full, one, two;
static float da[H*SQ], db[H*SQ];

void *memset(void *s, int value, __SIZE_TYPE__ n) {
    unsigned char *p = s;
    for (__SIZE_TYPE__ i=0; i<n; ++i) p[i] = (unsigned char)value;
    return s;
}
static inline V read4(const float *p) {
    V v;
    __builtin_memcpy(&v, p, 16);
    return v;
}
static inline void write4(float *p, V v) { __builtin_memcpy(p, &v, 16); }
static inline float sum4(V t) { return (t[0]+t[1]) + (t[2]+t[3]); }
static inline void add4(float *p, V val) { write4(p, read4(p) + val); }
static inline V splat(float v) { return (V){v,v,v,v}; }
static inline void clear(float *a, int count) {
    for (int j=0;j<count;++j) a[j]=0;
}
static inline int pos(int y, int x, int side) { return y * side + x; }

PUBLIC("input") float *input(void) { return full.x; }
PUBLIC("output") float *output(void) { return full.z; }
PUBLIC("theta") float *theta(void) { return w; }
PUBLIC("gradient") float *gradient(void) { return dw; }
PUBLIC("losses") float *losses(void) { return terms; }
PUBLIC("side") int side(void) { return S; }
PUBLIC("parameters") int parameters(void) { return P; }

PUBLIC("prepare") void prepare(void) {
    for (int y=0; y<S/2; ++y) for (int x=0; x<S/2; ++x) {
        for (int c=0; c<3; ++c) {
            int k=3*pos(y,x,S/2)+c, j=3*pos(2*y,2*x,S)+c;
            one.x[k]=.5f*(full.x[j+3]+full.x[j+3*S]);
            two.x[k]=.5f*(full.x[j]+full.x[j+3*S+3]);
        }
    }
    b1power=b2power=1.f;
    clear(first,P);
    clear(second,P);
}

/* Each 3x3 layer writes sixteen features with LeakyReLU. */
static inline void conv(const float *source, float *out, int n, int depth,
                        const float *matrix, const float *bias) {
    for (int y=0; y<n; ++y) for (int x=0; x<n; ++x) {
        V a=read4(bias), b=read4(bias+4), c=read4(bias+8), d=read4(bias+12);
        for (int dy=-1; dy<=1; ++dy) {
            if ((uint)(y+dy)>=(uint)n) continue;
            for (int dx=-1; dx<=1; ++dx) {
                if ((uint)(x+dx)>=(uint)n) continue;
                const float *s=source+depth*pos(y+dy,x+dx,n);
                const float *k=matrix+((dy+1)*3+dx+1)*depth*H;
                for (int i=0; i<depth; ++i, k+=H) {
                    V v=splat(s[i]);
                    a+=v*read4(k); b+=v*read4(k+4); c+=v*read4(k+8); d+=v*read4(k+12);
                }
            }
        }
        float *u=out+H*pos(y,x,n);
        write4(u,a); write4(u+4,b); write4(u+8,c); write4(u+12,d);
        for (int i=0; i<H; ++i) if (u[i]<0.f) u[i]*=.2f;
    }
}
static void forward(Frame *image, int n) {
    conv(image->x,image->a,n,3,w,w+B1);
    conv(image->a,image->b,n,H,w+C2,w+B2);
    for (int i=0; i<n*n; ++i) for (int c=0; c<3; ++c) {
        V t=splat(0);
        for (int j=0; j<H; j+=4) t+=read4(image->b+i*H+j)*read4(w+C3+c*H+j);
        image->z[3*i+c]=image->x[3*i+c]-(sum4(t)+w[B3+c]);
    }
}

/* Back-propagate into weights and, for layer two, into the preceding features. */
static inline void adjoint(const float *source, const float *activation, float *delta,
                           int n, int depth, int offset, int bias, float *previous) {
    for (int y=0; y<n; ++y) for (int x=0; x<n; ++x) {
        int p=H*pos(y,x,n);
        float *r=delta+p;
        for (int i=0;i<H;++i) if (activation[p+i]<=0.f) r[i]*=.2f;
        V a=read4(r), b=read4(r+4), c=read4(r+8), d=read4(r+12);
        add4(dw+bias,a);add4(dw+bias+4,b);add4(dw+bias+8,c);add4(dw+bias+12,d);
        for (int dy=-1; dy<=1; ++dy) {
            if ((uint)(y+dy)>=(uint)n) continue;
            for (int dx=-1; dx<=1; ++dx) {
                if ((uint)(x+dx)>=(uint)n) continue;
                int t=depth*pos(y+dy,x+dx,n);
                int k=offset+((dy+1)*3+dx+1)*depth*H;
                for (int i=0; i<depth; ++i,k+=H) {
                    V v=splat(source[t+i]);
                    add4(dw+k,a*v); add4(dw+k+4,b*v);
                    add4(dw+k+8,c*v); add4(dw+k+12,d*v);
                    if (previous) {
                        V h=read4(w+k)*a+read4(w+k+4)*b+read4(w+k+8)*c+read4(w+k+12)*d;
                        previous[t+i]+=sum4(h);
                    }
                }
            }
        }
    }
}
static void backward(Frame *im, int n) {
    clear(db,n*n*H);
    clear(da,n*n*H);
    for (int i=0; i<n*n; ++i) for (int c=0; c<3; ++c) {
        float r=-im->dz[3*i+c];  /* g(x) = x - f(x) */
        dw[B3+c]+=r;
        for (int j=0; j<H; j+=4) {
            add4(dw+C3+c*H+j,read4(im->b+i*H+j)*splat(r));
            add4(db+i*H+j,read4(w+C3+c*H+j)*splat(r));
        }
    }
    adjoint(im->a,im->b,db,n,H,C2,B2,da);
    adjoint(im->x,im->a,da,n,3,0,B1,(float*)0);
}

static void evaluate(int use_scale, int need_gradient) {
    if (use_scale || !need_gradient) forward(&full,S);
    forward(&one,S/2); forward(&two,S/2);
    double pair=0, scale=0;
    const float factor=1.f/(3*(SQ/4));
    for (int y=0; y<S/2; ++y) for (int x=0; x<S/2; ++x) for (int c=0; c<3; ++c) {
        int i=3*pos(y,x,S/2)+c, j=3*pos(y*2,x*2,S)+c;
        float e1=one.z[i]-two.x[i], e2=two.z[i]-one.x[i];
        pair+=e1*e1+e2*e2;
        float r1=0, r2=0;
        if (use_scale) {
            r1=one.z[i]-.5f*(full.z[j+3]+full.z[j+3*S]);
            r2=two.z[i]-.5f*(full.z[j]+full.z[j+3*S+3]);
            full.dz[j+3]=full.dz[j+3*S]=-.5f*factor*r1;
            full.dz[j]=full.dz[j+3*S+3]=-.5f*factor*r2;
            scale+=r1*r1+r2*r2;
        }
        one.dz[i]=factor*(e1+r1);
        two.dz[i]=factor*(e2+r2);
    }
    terms[0]=(float)(pair*.5*factor);
    terms[1]=(float)(scale*.5*factor);
    if (need_gradient) {
        clear(dw,P);
        backward(&one,S/2); backward(&two,S/2);
        if (use_scale) backward(&full,S);
    }
}
PUBLIC("measure") void measure(int use_scale) { evaluate(use_scale,0); }
PUBLIC("differentiate") void differentiate(int use_scale) { evaluate(use_scale,1); }
PUBLIC("train") void train(int steps, int use_scale, float lr) {
    for (int step=0; step<steps; ++step) {
        evaluate(use_scale,1);
        b1power*=.9f; b2power*=.999f;
        float rate=lr/(1.f-b1power), correction=1.f/(1.f-b2power);
        for (int i=0;i<P;++i) {
            float g=dw[i];
            first[i]=.9f*first[i]+.1f*g;
            second[i]=.999f*second[i]+.001f*g*g;
            w[i]-=rate*first[i]/(__builtin_sqrtf(second[i]*correction)+1e-8f);
        }
    }
    measure(use_scale);
}
