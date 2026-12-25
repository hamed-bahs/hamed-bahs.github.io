/* ============================================================
   "قاعدة البيانات" بتاعة المنصة التجريبية:
   الحسابات، الكورسات، الفصول، والأسئلة.
   ده اللي بيلعب دور السيرفر في الديمو.
   ============================================================ */
window.QUREO_DATA = {
  accounts: [
    { code: '2025001', password: 'qureo123', name: 'حامد الشيخ' },
    { code: '2025002', password: 'qureo123', name: 'طالب تجريبي' }
  ],

  courses: [
    {
      id: 'js',
      title: 'جافا سكريبت',
      subtitle: 'JavaScript',
      badge: 'JS',
      color: '#f7df1e',
      chapters: [
        {
          id: 'js-1',
          title: 'الأساسيات',
          questions: [
            { id: 'js-1-1', type: 'mcq', prompt: 'إيه الطريقة الصح لتعريف متغير في جافا سكريبت؟',
              options: ['variable x = 5', 'let x = 5', 'v x = 5', 'define x = 5'], answer: 1 },
            { id: 'js-1-2', type: 'fill', prompt: 'كمّل السطر ده:', code: '___ name = "حامد";', answer: 'let' },
            { id: 'js-1-3', type: 'output', prompt: 'إيه اللي هيطبعه السطر ده؟', code: 'console.log(2 + "2")', answer: '22' },
            { id: 'js-1-4', type: 'mcq', prompt: 'إيه نوع القيمة "5"؟',
              options: ['number', 'string', 'boolean', 'object'], answer: 1 },
            { id: 'js-1-5', type: 'fill', prompt: 'المعامل اللي بيقارن القيمة والنوع مع بعض:', answer: '===' },
            { id: 'js-1-6', type: 'output', prompt: 'إيه الناتج؟', code: 'console.log(10 % 3)', answer: '1' }
          ]
        },
        {
          id: 'js-2',
          title: 'الدوال',
          questions: [
            { id: 'js-2-1', type: 'mcq', prompt: 'إزاي بنعرّف دالة عادية؟',
              options: ['function sum(a, b) { }', 'def sum(a, b):', 'func sum(a, b) { }', 'fn sum(a, b) { }'], answer: 0 },
            { id: 'js-2-2', type: 'fill', prompt: 'الكلمة اللي بترجّع قيمة من الدالة:', answer: 'return' },
            { id: 'js-2-3', type: 'output', prompt: 'إيه الناتج؟',
              code: 'function mul(a, b) {\n  return a * b;\n}\nconsole.log(mul(3, 4))', answer: '12' },
            { id: 'js-2-4', type: 'mcq', prompt: 'الدالة السهمية بتتكتب بأنهي علامة؟',
              options: ['->', '=>', '::', '>>'], answer: 1 },
            { id: 'js-2-5', type: 'output', prompt: 'إيه الناتج؟', code: 'console.log(typeof [])', answer: 'object' },
            { id: 'js-2-6', type: 'fill', prompt: 'الدالة اللي بتلف على كل عنصر في مصفوفة وترجّع مصفوفة جديدة:', answer: 'map' }
          ]
        },
        {
          id: 'js-3',
          title: 'المصفوفات والكائنات',
          questions: [
            { id: 'js-3-1', type: 'mcq', prompt: 'إيه طول المصفوفة [1, 2, 3]؟',
              options: ['2', '3', '4', 'undefined'], answer: 1 },
            { id: 'js-3-2', type: 'fill', prompt: 'الخاصية اللي بترجّع عدد عناصر المصفوفة:', answer: 'length' },
            { id: 'js-3-3', type: 'output', prompt: 'إيه الناتج؟',
              code: 'const a = [1, 2];\na.push(3);\nconsole.log(a.length)', answer: '3' },
            { id: 'js-3-4', type: 'mcq', prompt: 'إزاي بنوصل لخاصية اسمها name جوه كائن اسمه user؟',
              options: ['user->name', 'user[name]', 'user.name', 'user::name'], answer: 2 },
            { id: 'js-3-5', type: 'fill', prompt: 'الدالة اللي بتحوّل نص لرقم:', answer: 'Number' },
            { id: 'js-3-6', type: 'output', prompt: 'إيه الناتج؟', code: 'console.log("5" - 2)', answer: '3' }
          ]
        }
      ]
    },

    {
      id: 'py',
      title: 'بايثون',
      subtitle: 'Python',
      badge: 'PY',
      color: '#3776ab',
      chapters: [
        {
          id: 'py-1',
          title: 'الأساسيات',
          questions: [
            { id: 'py-1-1', type: 'mcq', prompt: 'إزاي بنطبع في بايثون؟',
              options: ['echo("مرحبا")', 'print("مرحبا")', 'console.log("مرحبا")', 'write("مرحبا")'], answer: 1 },
            { id: 'py-1-2', type: 'fill', prompt: 'الكلمة اللي بتعرّف دالة في بايثون:', answer: 'def' },
            { id: 'py-1-3', type: 'output', prompt: 'إيه الناتج؟', code: 'print(2 ** 3)', answer: '8' },
            { id: 'py-1-4', type: 'mcq', prompt: 'إيه نوع القيمة 3.5؟',
              options: ['int', 'float', 'str', 'bool'], answer: 1 },
            { id: 'py-1-5', type: 'fill', prompt: 'الرمز اللي بيبدأ بيه التعليق في بايثون:', answer: '#' },
            { id: 'py-1-6', type: 'output', prompt: 'إيه الناتج؟', code: 'print(len("قلم"))', answer: '3' }
          ]
        },
        {
          id: 'py-2',
          title: 'القوائم والحلقات',
          questions: [
            { id: 'py-2-1', type: 'mcq', prompt: 'إزاي بنعرّف قائمة؟',
              options: ['[1, 2, 3]', '{1, 2, 3}', '(1, 2, 3)', '<1, 2, 3>'], answer: 0 },
            { id: 'py-2-2', type: 'fill', prompt: 'الكلمة اللي بنلف بيها على عناصر القائمة:', answer: 'for' },
            { id: 'py-2-3', type: 'output', prompt: 'إيه الناتج؟',
              code: 'nums = [10, 20, 30]\nprint(nums[1])', answer: '20' },
            { id: 'py-2-4', type: 'mcq', prompt: 'range(3) بيدي أنهي أرقام؟',
              options: ['1, 2, 3', '0, 1, 2', '0, 1, 2, 3', '1, 2'], answer: 1 },
            { id: 'py-2-5', type: 'fill', prompt: 'الدالة اللي بتضيف عنصر في آخر القائمة:', answer: 'append' },
            { id: 'py-2-6', type: 'output', prompt: 'إيه الناتج؟', code: 'print(sum([1, 2, 3]))', answer: '6' }
          ]
        },
        {
          id: 'py-3',
          title: 'الدوال والشروط',
          questions: [
            { id: 'py-3-1', type: 'mcq', prompt: 'إزاي بنكتب شرط في بايثون؟',
              options: ['if (x > 5) { }', 'if x > 5:', 'if x > 5 then', 'when x > 5:'], answer: 1 },
            { id: 'py-3-2', type: 'fill', prompt: 'الكلمة اللي بتستخدمها للشرط اللي بعده:', answer: 'elif' },
            { id: 'py-3-3', type: 'output', prompt: 'إيه الناتج؟',
              code: 'def double(x):\n    return x * 2\n\nprint(double(5))', answer: '10' },
            { id: 'py-3-4', type: 'mcq', prompt: 'else بتيجي بعد إيه؟',
              options: ['loop', 'if', 'def', 'print'], answer: 1 },
            { id: 'py-3-5', type: 'fill', prompt: 'الكلمة اللي بترجّع قيمة من دالة بايثون:', answer: 'return' },
            { id: 'py-3-6', type: 'output', prompt: 'إيه الناتج؟', code: 'print("a" in "cat")', answer: 'True' }
          ]
        }
      ]
    }
  ]
};
